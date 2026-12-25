import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Copy,
  LayoutTemplate,
  Pencil,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import ConfirmDialog from '../../components/organization/ConfirmDialog.jsx';
import TaskTemplateForm from '../../components/tasks/TaskTemplateForm.jsx';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import { listProjects } from '../../services/projectService.js';
import {
  createTaskFromTemplate,
  createTaskTemplate,
  deleteTaskTemplate,
  duplicateTaskTemplate,
  listTaskTemplates,
  listWorkflows,
  updateTaskTemplate,
} from '../../services/taskAutomationService.js';
import { DEMO_ACTOR_ID, TASK_PRIORITY_DOT } from '../../utils/taskHelpers.js';

export default function TaskTemplateLibrary() {
  const { activeOrgId, showToast } = useOrganization();
  const navigate = useNavigate();

  const [templates, setTemplates] = useState([]);
  const [projects, setProjects] = useState([]);
  const [statuses, setStatuses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingTpl, setEditingTpl] = useState(null);
  const [saving, setSaving] = useState(false);

  const [useModalTpl, setUseModalTpl] = useState(null);
  const [targetProjectId, setTargetProjectId] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [creatingTask, setCreatingTask] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(
    async (signal) => {
      if (!activeOrgId) return;
      setLoading(true);
      setError('');
      try {
        const [tplRes, projRes, wfRes] = await Promise.all([
          listTaskTemplates(activeOrgId, signal),
          listProjects({ organization: activeOrgId, page_size: 50 }, signal),
          listWorkflows(activeOrgId, signal).catch(() => ({ results: [] })),
        ]);
        if (signal?.aborted) return;
        setTemplates(tplRes?.results || []);
        const projs = projRes?.results || [];
        setProjects(projs);
        if (projs.length > 0 && !targetProjectId) {
          setTargetProjectId(String(projs[0].id));
        }
        const defaultWf =
          (wfRes?.results || []).find((w) => w.is_default) ||
          (wfRes?.results || [])[0];
        setStatuses(defaultWf?.statuses || []);
      } catch (err) {
        if (!signal?.aborted) {
          setError(extractApiErrorMessage(err, 'Failed to load task templates.'));
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [activeOrgId, targetProjectId]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  async function handleSaveTemplate(payload) {
    setSaving(true);
    try {
      if (editingTpl) {
        await updateTaskTemplate(editingTpl.id, payload, DEMO_ACTOR_ID);
        showToast('Template updated.');
      } else {
        await createTaskTemplate(
          { ...payload, organization: activeOrgId },
          DEMO_ACTOR_ID
        );
        showToast('Template created.');
      }
      setFormOpen(false);
      setEditingTpl(null);
      await loadData();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to save template.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDuplicate(tpl) {
    try {
      await duplicateTaskTemplate(tpl.id, DEMO_ACTOR_ID);
      showToast(`Duplicated "${tpl.name}".`);
      await loadData();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to duplicate template.'), 'error');
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteTaskTemplate(deleteTarget.id, DEMO_ACTOR_ID);
      showToast(`Deleted "${deleteTarget.name}".`);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to delete template.'), 'error');
    } finally {
      setDeleting(false);
    }
  }

  async function handleCreateTaskFromTemplate(e) {
    e.preventDefault();
    if (!useModalTpl || !targetProjectId) return;
    setCreatingTask(true);
    try {
      const created = await createTaskFromTemplate(
        useModalTpl.id,
        {
          project: Number(targetProjectId),
          title: customTitle.trim() || useModalTpl.name,
        },
        DEMO_ACTOR_ID
      );
      showToast(`Created task ${created.task_key} from template.`);
      setUseModalTpl(null);
      setCustomTitle('');
      navigate(`/tasks/${created.id}`);
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to create task.'), 'error');
    } finally {
      setCreatingTask(false);
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Task Templates
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Standardize recurring deliverables with reusable checklists, labels, and subtasks.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingTpl(null);
            setFormOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Template
        </button>
      </header>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          {error}
        </div>
      )}

      {formOpen && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="mb-4 text-base font-semibold text-slate-900">
            {editingTpl ? 'Edit Template' : 'Create Task Template'}
          </h2>
          <TaskTemplateForm
            key={editingTpl?.id || 'new'}
            initialValues={editingTpl || {}}
            statuses={statuses}
            submitting={saving}
            onSubmit={handleSaveTemplate}
            onCancel={() => {
              setFormOpen(false);
              setEditingTpl(null);
            }}
          />
        </section>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="h-44 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </div>
      ) : templates.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <LayoutTemplate className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-slate-800">No task templates yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Create your first template or save any existing task as a template from its detail page.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {templates.map((tpl) => (
            <article
              key={tpl.id}
              className="flex flex-col rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-semibold text-slate-900">
                    {tpl.name}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1 capitalize">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          TASK_PRIORITY_DOT[tpl.default_priority] || 'bg-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                      {tpl.default_priority}
                    </span>
                    <span className="capitalize">
                      {String(tpl.default_status || 'todo').replace(/_/g, ' ')}
                    </span>
                    {tpl.estimated_hours ? <span>{tpl.estimated_hours}h est.</span> : null}
                  </div>
                </div>
              </div>

              <p className="mt-2.5 line-clamp-2 text-xs text-slate-600 flex-1">
                {tpl.description || 'No description provided.'}
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 tabular-nums">
                <span>{(tpl.checklist_items || []).length} checklist items</span>
                <span>{(tpl.subtasks || []).length} subtasks</span>
                <span>{(tpl.default_labels || []).length} labels</span>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setUseModalTpl(tpl);
                    setCustomTitle(tpl.name);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Use Template
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleDuplicate(tpl)}
                    aria-label={`Duplicate ${tpl.name}`}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-800 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTpl(tpl);
                      setFormOpen(true);
                    }}
                    aria-label={`Edit ${tpl.name}`}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-800 cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(tpl)}
                    aria-label={`Delete ${tpl.name}`}
                    className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {useModalTpl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !creatingTask) {
              setUseModalTpl(null);
            }
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Create task from template"
            onSubmit={handleCreateTaskFromTemplate}
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-semibold text-slate-900">
                Use &ldquo;{useModalTpl.name}&rdquo;
              </h2>
              <button
                type="button"
                onClick={() => setUseModalTpl(null)}
                aria-label="Close modal"
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Task Title
              </label>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Target Project
              </label>
              <select
                value={targetProjectId}
                onChange={(e) => setTargetProjectId(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
              >
                <option value="">Select a project...</option>
                {projects.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={creatingTask}
                onClick={() => setUseModalTpl(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingTask || !targetProjectId}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                {creatingTask ? 'Creating...' : 'Create Task'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete template"
        description={`Remove template "${deleteTarget?.name || ''}"? Existing tasks created from it will not be affected.`}
        confirmLabel="Delete Template"
        isDestructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setDeleteTarget(null)}
      />
    </div>
  );
}
