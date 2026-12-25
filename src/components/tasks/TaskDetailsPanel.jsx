import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  Clock,
  ExternalLink,
  FolderKanban,
  Users,
  X,
} from 'lucide-react';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import {
  getTask,
  listTaskActivities,
  listTaskAttachments,
  listTaskComments,
  updateTask,
  updateTaskStatus,
} from '../../services/taskService.js';
import { formatShortDate } from '../../utils/projectHelpers.js';
import {
  DEMO_ACTOR_ID,
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
} from '../../utils/taskHelpers.js';
import TaskActivity from './TaskActivity.jsx';
import TaskAttachments from './TaskAttachments.jsx';
import TaskComments from './TaskComments.jsx';

export default function TaskDetailsPanel({
  taskId,
  employees = [],
  actorId = DEMO_ACTOR_ID,
  onClose,
  onTaskUpdated,
  onToast,
}) {
  const [task, setTask] = useState(null);
  const [comments, setComments] = useState([]);
  const [attachments, setAttachments] = useState([]);
  const [activities, setActivities] = useState([]);
  const [activeTab, setActiveTab] = useState('comments');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadAll = useCallback(
    async (signal) => {
      if (!taskId) return;
      setLoading(true);
      setError('');
      try {
        const [taskData, commentsRes, attachmentsRes, activitiesRes] =
          await Promise.all([
            getTask(taskId, signal),
            listTaskComments(taskId, signal),
            listTaskAttachments(taskId, signal),
            listTaskActivities(taskId, signal),
          ]);
        if (signal?.aborted) return;
        setTask(taskData);
        setComments(commentsRes?.results || []);
        setAttachments(attachmentsRes?.results || []);
        setActivities(activitiesRes?.results || []);
      } catch (err) {
        if (!signal?.aborted) {
          setError(extractApiErrorMessage(err, 'Failed to load task details.'));
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [taskId]
  );

  useEffect(() => {
    if (!taskId) return undefined;
    const controller = new AbortController();
    loadAll(controller.signal);
    return () => controller.abort();
  }, [taskId, loadAll]);

  useEffect(() => {
    if (!taskId) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [taskId, onClose]);

  if (!taskId) return null;

  async function handleQuickStatus(nextStatus) {
    if (!task || task.status === nextStatus) return;
    setSaving(true);
    try {
      const updated = await updateTaskStatus(task.id, { status: nextStatus }, actorId);
      setTask(updated);
      onToast?.(`Moved ${updated.task_key} to ${updated.status_label}.`);
      const actRes = await listTaskActivities(task.id);
      setActivities(actRes?.results || []);
      onTaskUpdated?.(updated);
    } catch (err) {
      onToast?.(extractApiErrorMessage(err, 'Failed to update status.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickField(field, value) {
    if (!task) return;
    setSaving(true);
    try {
      const payload =
        field === 'assignee' ? { assignee: value ? Number(value) : null } : { [field]: value };
      const updated = await updateTask(task.id, payload, actorId);
      setTask(updated);
      onToast?.('Task updated.');
      const actRes = await listTaskActivities(task.id);
      setActivities(actRes?.results || []);
      onTaskUpdated?.(updated);
    } catch (err) {
      onToast?.(extractApiErrorMessage(err, 'Failed to update task.'), 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-slate-900/40"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Task details panel"
        className="flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-white shadow-xl"
      >
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            {task && (
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                {task.task_key}
              </span>
            )}
            <h2 className="truncate text-sm font-semibold text-slate-900">
              {loading && !task ? 'Loading task...' : 'Task Details'}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {task && (
              <Link
                to={`/tasks/${task.id}`}
                onClick={onClose}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                Open Full Page
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close details panel"
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              {error}
            </div>
          ) : loading && !task ? (
            <div className="space-y-4">
              <div className="h-7 w-3/4 animate-pulse rounded bg-slate-100" />
              <div className="h-20 animate-pulse rounded bg-slate-100" />
              <div className="h-32 animate-pulse rounded bg-slate-100" />
            </div>
          ) : task ? (
            <div className="space-y-5">
              <div>
                <h3 className="text-lg font-semibold leading-snug text-slate-900">
                  {task.title}
                </h3>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <FolderKanban className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    {task.project_name || '—'}
                  </span>
                  {task.team_name && (
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      {task.team_name}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    Due {formatShortDate(task.due_date)}
                  </span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    {task.actual_hours ?? 0}h / {task.estimated_hours ?? '—'}h
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 sm:grid-cols-3">
                <div>
                  <label className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                    Status
                  </label>
                  <select
                    disabled={saving}
                    value={task.status}
                    onChange={(e) => handleQuickStatus(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
                  >
                    {TASK_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                    Priority
                  </label>
                  <select
                    disabled={saving}
                    value={task.priority}
                    onChange={(e) => handleQuickField('priority', e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
                  >
                    {TASK_PRIORITY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                    Assignee
                  </label>
                  <select
                    disabled={saving}
                    value={task.assignee ? String(task.assignee) : ''}
                    onChange={(e) => handleQuickField('assignee', e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">Unassigned</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={String(emp.id)}>
                        {emp.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Description
                </h4>
                <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                  {task.description || 'No description provided.'}
                </p>
              </div>

              {Array.isArray(task.tags) && task.tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-3">
                  {task.tags.map((tag) => (
                    <span
                      key={tag.id || tag.name}
                      className="inline-flex items-center gap-1.5 text-xs text-slate-600"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: tag.color || '#64748B' }}
                        aria-hidden="true"
                      />
                      {tag.name}
                    </span>
                  ))}
                </div>
              )}

              <div className="border-t border-slate-200 pt-4">
                <div
                  role="tablist"
                  aria-label="Task panel sections"
                  className="mb-4 flex items-center gap-5 border-b border-slate-200"
                >
                  {[
                    { id: 'comments', label: `Comments (${comments.length})` },
                    { id: 'attachments', label: `Attachments (${attachments.length})` },
                    { id: 'activity', label: `Activity (${activities.length})` },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      role="tab"
                      type="button"
                      aria-selected={activeTab === tab.id}
                      onClick={() => setActiveTab(tab.id)}
                      className={`border-b-2 pb-2.5 text-xs font-semibold transition-colors ${
                        activeTab === tab.id
                          ? 'border-blue-600 text-blue-700'
                          : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {activeTab === 'comments' && (
                  <TaskComments
                    taskId={task.id}
                    comments={comments}
                    actorId={actorId}
                    onChange={async () => {
                      await loadAll();
                      onTaskUpdated?.();
                    }}
                    onToast={onToast}
                  />
                )}
                {activeTab === 'attachments' && (
                  <TaskAttachments
                    taskId={task.id}
                    attachments={attachments}
                    actorId={actorId}
                    onChange={async () => {
                      await loadAll();
                      onTaskUpdated?.();
                    }}
                    onToast={onToast}
                  />
                )}
                {activeTab === 'activity' && <TaskActivity activities={activities} />}
              </div>
            </div>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
