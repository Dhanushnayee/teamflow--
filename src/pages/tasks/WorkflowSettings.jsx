import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Columns3, GitBranch, Lock } from 'lucide-react';
import WorkflowStatusEditor from '../../components/tasks/WorkflowStatusEditor.jsx';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import {
  addWorkflowStatus,
  deleteWorkflowStatus,
  listWorkflows,
  updateWorkflowStatus,
} from '../../services/taskAutomationService.js';
import { DEMO_ACTOR_ID } from '../../utils/taskHelpers.js';

export default function WorkflowSettings() {
  const { activeOrgId, showToast } = useOrganization();
  const { profile } = usePreferences();
  const isAdmin = !profile || profile.role === 'organization_admin';

  const [workflows, setWorkflows] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadWorkflows = useCallback(
    async (signal) => {
      if (!activeOrgId) return;
      setLoading(true);
      setError('');
      try {
        const res = await listWorkflows(activeOrgId, signal);
        if (signal?.aborted) return;
        const list = res?.results || [];
        setWorkflows(list);
        if (list.length > 0 && !selectedId) {
          const def = list.find((w) => w.is_default) || list[0];
          setSelectedId(def.id);
        }
      } catch (err) {
        if (!signal?.aborted) {
          setError(extractApiErrorMessage(err, 'Failed to load workflows.'));
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [activeOrgId, selectedId]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadWorkflows(controller.signal);
    return () => controller.abort();
  }, [loadWorkflows]);

  const activeWorkflow =
    workflows.find((w) => w.id === selectedId) || workflows[0] || null;

  async function handleAddStatus(payload) {
    if (!activeWorkflow) return false;
    setBusy(true);
    try {
      await addWorkflowStatus(activeWorkflow.id, payload, DEMO_ACTOR_ID);
      showToast(`Added status "${payload.label}".`);
      await loadWorkflows();
      return true;
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to add status.'), 'error');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateStatus(statusId, patch) {
    if (!activeWorkflow) return;
    setBusy(true);
    try {
      await updateWorkflowStatus(activeWorkflow.id, statusId, patch, DEMO_ACTOR_ID);
      showToast('Workflow status updated.');
      await loadWorkflows();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to update status.'), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteStatus(statusId, migrateTo) {
    if (!activeWorkflow) return;
    setBusy(true);
    try {
      await deleteWorkflowStatus(activeWorkflow.id, statusId, migrateTo, DEMO_ACTOR_ID);
      showToast('Custom status deleted.');
      await loadWorkflows();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to delete status.'), 'error');
    } finally {
      setBusy(false);
    }
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
        <Lock className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
        <h1 className="mt-3 text-lg font-semibold text-slate-900">
          Administrator Access Required
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Only organization administrators can modify custom task workflows and transition rules.
        </p>
        <Link
          to="/tasks/board"
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <Columns3 className="h-4 w-4" aria-hidden="true" />
          Back to Kanban Board
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Workflow Settings
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Customize Kanban stages, colors, categories, terminal flags, and allowed status transitions.
          </p>
        </div>
        <Link
          to="/tasks/board"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <Columns3 className="h-4 w-4 text-slate-500" aria-hidden="true" />
          View Kanban Board
        </Link>
      </header>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </div>
      )}

      {loading && !activeWorkflow ? (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : activeWorkflow ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm">
            <GitBranch className="h-4 w-4 text-blue-600" aria-hidden="true" />
            <span className="font-semibold text-slate-900">{activeWorkflow.name}</span>
            <span className="text-xs text-slate-500">
              — {activeWorkflow.statuses?.length || 0} stages
            </span>
          </div>

          <WorkflowStatusEditor
            statuses={activeWorkflow.statuses || []}
            busy={busy}
            onAdd={handleAddStatus}
            onUpdate={handleUpdateStatus}
            onDelete={handleDeleteStatus}
          />
        </div>
      ) : null}
    </div>
  );
}
