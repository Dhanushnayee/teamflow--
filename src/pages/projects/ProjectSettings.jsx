import { useEffect, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { Archive, Ban, RotateCcw, Trash2 } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  extractApiErrorMessage,
  listOrganizationEmployees,
} from '../../services/organizationService.js';
import { listTeams } from '../../services/teamService.js';
import { deleteProject, updateProject } from '../../services/projectService.js';
import ProjectForm from '../../components/projects/ProjectForm.jsx';
import ConfirmDialog from '../../components/organization/ConfirmDialog.jsx';

export default function ProjectSettings() {
  const { project, refreshProject } = useOutletContext();
  const navigate = useNavigate();
  const { showToast } = useOrganization();

  const [teams, setTeams] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');
  const [serverFieldErrors, setServerFieldErrors] = useState({});

  const [confirmAction, setConfirmAction] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function loadOptions() {
      try {
        const [teamData, empData] = await Promise.all([
          listTeams({ organization: project.organization, page_size: 50 }, controller.signal),
          listOrganizationEmployees(
            project.organization,
            { page_size: 50, sort: 'full_name' },
            controller.signal
          ),
        ]);
        setTeams(Array.isArray(teamData?.results) ? teamData.results : []);
        setEmployees(Array.isArray(empData?.results) ? empData.results : []);
      } catch {
        // Ignore cancellation
      }
    }
    loadOptions();
    return () => controller.abort();
  }, [project.organization]);

  const handleSave = async (payload) => {
    setSubmitting(true);
    setServerError('');
    setServerFieldErrors({});
    try {
      await updateProject(project.id, payload);
      showToast('Project settings saved.');
      await refreshProject();
    } catch (err) {
      setServerError(extractApiErrorMessage(err, 'Unable to update project.'));
      setServerFieldErrors(err?.response?.data?.errors || {});
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmLifecycle = async () => {
    if (!confirmAction) return;
    setActionLoading(true);
    try {
      if (confirmAction === 'delete') {
        await deleteProject(project.id);
        showToast(`Deleted project "${project.name}".`);
        navigate('/projects/directory');
        return;
      }
      if (confirmAction === 'archive') {
        await updateProject(project.id, { archived: true });
        showToast(`Archived "${project.name}".`);
      } else if (confirmAction === 'restore') {
        await updateProject(project.id, { archived: false });
        showToast(`Restored "${project.name}" to active portfolio.`);
      } else if (confirmAction === 'cancel') {
        await updateProject(project.id, { status: 'cancelled' });
        showToast(`Marked "${project.name}" as Cancelled.`);
      }
      setConfirmAction(null);
      await refreshProject();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Action could not be completed.'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const dialogConfig = {
    archive: {
      title: 'Archive Project',
      description: `Archive "${project.name}"? It will be hidden from the active portfolio until restored.`,
      confirmLabel: 'Archive Project',
      isDestructive: false,
    },
    restore: {
      title: 'Restore Project',
      description: `Restore "${project.name}" back to the active organization portfolio?`,
      confirmLabel: 'Restore Project',
      isDestructive: false,
    },
    cancel: {
      title: 'Cancel Project',
      description: `Mark "${project.name}" as Cancelled? All milestones and member history will remain intact.`,
      confirmLabel: 'Mark Cancelled',
      isDestructive: true,
    },
    delete: {
      title: 'Delete Project Permanently',
      description: `Permanently delete "${project.name}" (${project.project_key}), all project members, milestones, and activity history? This action cannot be undone.`,
      confirmLabel: 'Delete Project',
      isDestructive: true,
    },
  };

  const activeDialog = confirmAction ? dialogConfig[confirmAction] : null;

  return (
    <div className="space-y-6">
      <ProjectForm
        mode="edit"
        initialValues={project}
        teams={teams}
        employees={employees}
        submitting={submitting}
        serverError={serverError}
        serverFieldErrors={serverFieldErrors}
        onSubmit={handleSave}
      />

      <section className="rounded-xl border border-rose-200 bg-white p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">Project Lifecycle & Danger Zone</h2>
        <p className="mt-1 text-xs text-slate-500">
          Archive, cancel, or permanently remove this project from your organization.
        </p>

        <div className="mt-4 divide-y divide-slate-100">
          <div className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-slate-900">
                {project.archived ? 'Restore Project' : 'Archive Project'}
              </p>
              <p className="text-xs text-slate-500">
                {project.archived
                  ? 'Return this project to active portfolio counts and default directory views.'
                  : 'Remove from active portfolio counts while preserving all project records.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmAction(project.archived ? 'restore' : 'archive')}
              className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {project.archived ? (
                <>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Restore
                </>
              ) : (
                <>
                  <Archive className="h-4 w-4" aria-hidden="true" />
                  Archive
                </>
              )}
            </button>
          </div>

          {project.status !== 'cancelled' && (
            <div className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium text-slate-900">Cancel Project</p>
                <p className="text-xs text-slate-500">
                  Update status to Cancelled without deleting historical records.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmAction('cancel')}
                className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-sm font-medium text-amber-800 hover:bg-amber-100"
              >
                <Ban className="h-4 w-4" aria-hidden="true" />
                Cancel Project
              </button>
            </div>
          )}

          <div className="flex flex-col gap-3 pt-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-rose-700">Delete Project</p>
              <p className="text-xs text-slate-500">
                Permanently remove this project, its members, milestones, and activity log.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmAction('delete')}
              className="inline-flex w-fit items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-rose-700"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              Delete Project
            </button>
          </div>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(activeDialog)}
        title={activeDialog?.title || ''}
        description={activeDialog?.description || ''}
        confirmLabel={activeDialog?.confirmLabel || 'Confirm'}
        isDestructive={Boolean(activeDialog?.isDestructive)}
        loading={actionLoading}
        onConfirm={handleConfirmLifecycle}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
