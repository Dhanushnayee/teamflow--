import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import {
  createProjectMilestone,
  deleteMilestone,
  listProjectMilestones,
  updateMilestone,
} from '../../services/projectService.js';
import MilestoneTimeline from '../../components/projects/MilestoneTimeline.jsx';
import MilestoneForm from '../../components/projects/MilestoneForm.jsx';
import ConfirmDialog from '../../components/organization/ConfirmDialog.jsx';

export default function ProjectMilestones() {
  const { project, refreshProject } = useOutletContext();
  const { showToast } = useOrganization();

  const [milestones, setMilestones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMilestone, setEditingMilestone] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [deletingMilestone, setDeletingMilestone] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadMilestones = useCallback(
    async (signal) => {
      setLoading(true);
      try {
        const data = await listProjectMilestones(project.id, signal);
        setMilestones(Array.isArray(data?.results) ? data.results : []);
      } catch {
        // Ignore cancellation
      } finally {
        setLoading(false);
      }
    },
    [project.id]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadMilestones(controller.signal);
    return () => controller.abort();
  }, [loadMilestones]);

  const handleSubmit = async (payload) => {
    setSubmitting(true);
    setFormError('');
    try {
      if (editingMilestone) {
        await updateMilestone(editingMilestone.id, payload);
        showToast('Milestone updated.');
      } else {
        await createProjectMilestone(project.id, payload);
        showToast('Milestone added.');
      }
      setModalOpen(false);
      setEditingMilestone(null);
      await Promise.all([loadMilestones(), refreshProject()]);
    } catch (err) {
      setFormError(extractApiErrorMessage(err, 'Unable to save milestone.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (ms, nextStatus) => {
    try {
      await updateMilestone(ms.id, { status: nextStatus });
      showToast(`Milestone "${ms.title}" updated.`);
      await Promise.all([loadMilestones(), refreshProject()]);
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to update milestone status.'), 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingMilestone) return;
    setDeleting(true);
    try {
      await deleteMilestone(deletingMilestone.id);
      showToast(`Deleted milestone "${deletingMilestone.title}".`);
      setDeletingMilestone(null);
      await Promise.all([loadMilestones(), refreshProject()]);
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to delete milestone.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Delivery Milestones</h2>
          <p className="text-xs text-slate-500">
            Track scheduled checkpoints, status changes, and completion timestamps.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingMilestone(null);
            setFormError('');
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Milestone
        </button>
      </div>

      <MilestoneTimeline
        milestones={milestones}
        loading={loading}
        onStatusChange={handleStatusChange}
        onEdit={(ms) => {
          setEditingMilestone(ms);
          setFormError('');
          setModalOpen(true);
        }}
        onDelete={setDeletingMilestone}
      />

      <MilestoneForm
        open={modalOpen}
        milestone={editingMilestone}
        submitting={submitting}
        serverError={formError}
        onSubmit={handleSubmit}
        onCancel={() => {
          setModalOpen(false);
          setEditingMilestone(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingMilestone)}
        title="Delete Milestone"
        description={`Delete milestone "${deletingMilestone?.title || ''}"? This cannot be undone.`}
        confirmLabel="Delete Milestone"
        isDestructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingMilestone(null)}
      />
    </div>
  );
}
