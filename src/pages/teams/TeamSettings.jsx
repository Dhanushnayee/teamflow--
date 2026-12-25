import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  extractApiErrorMessage,
  extractApiFieldErrors,
  listOrganizationEmployees,
} from '../../services/organizationService.js';
import { deleteTeam, getTeam, updateTeam } from '../../services/teamService.js';
import TeamForm from '../../components/teams/TeamForm.jsx';
import ConfirmDialog from '../../components/organization/ConfirmDialog.jsx';

export default function TeamSettings() {
  const { teamId } = useParams();
  const navigate = useNavigate();
  const { activeOrgId, showToast } = useOrganization();

  const [team, setTeam] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(
    async (signal) => {
      if (!teamId) return;
      setLoading(true);
      setError('');
      try {
        const teamData = await getTeam(teamId, signal);
        setTeam(teamData);
        const orgId = teamData.organization || activeOrgId;
        if (orgId) {
          const empData = await listOrganizationEmployees(
            orgId,
            { page_size: 50, sort: 'full_name' },
            signal
          );
          setEmployees(Array.isArray(empData?.results) ? empData.results : []);
        }
      } catch (err) {
        if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
        setError(extractApiErrorMessage(err, 'Unable to load team settings.'));
      } finally {
        setLoading(false);
      }
    },
    [teamId, activeOrgId]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  const handleSave = async (payload) => {
    if (!team) return;
    setSaving(true);
    setError('');
    setFieldErrors({});
    try {
      const updated = await updateTeam(team.id, payload);
      setTeam(updated);
      showToast(`Saved settings for '${updated.name}'.`);
      navigate(`/teams/${updated.id}`);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Could not update team settings.'));
      setFieldErrors(extractApiFieldErrors(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!team) return;
    setDeleting(true);
    try {
      const name = team.name;
      await deleteTeam(team.id);
      setDeleteOpen(false);
      showToast(`Deleted team '${name}'.`);
      navigate('/teams/directory');
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to delete team.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <Link
          to={team ? `/teams/${team.id}` : '/teams/directory'}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-600"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {team ? `Back to ${team.name}` : 'Back to Teams Directory'}
        </Link>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
          Team Settings
        </h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Update team name, description, leader assignment, avatar URL, and status.
        </p>
      </div>

      {loading && !team ? (
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
      ) : !team ? (
        <div className="rounded-xl border border-rose-200 bg-white p-10 text-center">
          <p className="text-sm font-semibold text-slate-900">Team not found</p>
          <p className="mt-1 text-xs text-slate-500">{error}</p>
        </div>
      ) : (
        <>
          <TeamForm
            mode="edit"
            initialValues={team}
            employees={employees}
            submitting={saving}
            serverError={error}
            serverFieldErrors={fieldErrors}
            onSubmit={handleSave}
            onCancel={() => navigate(`/teams/${team.id}`)}
          />

          <section className="rounded-xl border border-rose-200 bg-white p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Delete Team</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Permanently remove this team and its membership links. Employees remain in the organization directory.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-white px-4 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Delete Team
              </button>
            </div>
          </section>

          <ConfirmDialog
            open={deleteOpen}
            title="Delete Team"
            description={`Are you sure you want to permanently delete "${team.name}"? This cannot be undone.`}
            confirmLabel="Delete Team"
            isDestructive
            loading={deleting}
            onConfirm={handleDelete}
            onCancel={() => setDeleteOpen(false)}
          />
        </>
      )}
    </div>
  );
}
