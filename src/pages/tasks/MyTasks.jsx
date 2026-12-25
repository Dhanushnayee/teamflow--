import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  MessageSquare,
  Plus,
  RefreshCw,
} from 'lucide-react';
import TaskDetailsPanel from '../../components/tasks/TaskDetailsPanel.jsx';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  extractApiErrorMessage,
  listOrganizationEmployees,
} from '../../services/organizationService.js';
import { getMyTasks, updateTaskStatus } from '../../services/taskService.js';
import { formatShortDate } from '../../utils/projectHelpers.js';
import {
  DEMO_ACTOR_ID,
  TASK_PRIORITY_DOT,
  TASK_PRIORITY_TEXT,
  TASK_STATUS_OPTIONS,
} from '../../utils/taskHelpers.js';

const MY_TASK_TABS = [
  { id: 'all', label: 'All' },
  { id: 'today', label: 'Today' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'completed', label: 'Completed' },
];

export default function MyTasks() {
  const { activeOrgId, showToast } = useOrganization();
  const [assigneeId, setAssigneeId] = useState(DEMO_ACTOR_ID);
  const [activeTab, setActiveTab] = useState('all');
  const [employees, setEmployees] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatingId, setUpdatingId] = useState(null);
  const [selectedTaskId, setSelectedTaskId] = useState(null);

  useEffect(() => {
    if (!activeOrgId) return undefined;
    const controller = new AbortController();
    listOrganizationEmployees(activeOrgId, { page_size: 100 }, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setEmployees(res?.results || []);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [activeOrgId]);

  const loadTasks = useCallback(
    async (signal) => {
      if (!activeOrgId) return;
      setLoading(true);
      setError('');
      try {
        const res = await getMyTasks(
          { organization: activeOrgId, assignee: assigneeId, tab: activeTab },
          signal
        );
        if (signal?.aborted) return;
        setTasks(res?.results || []);
      } catch (err) {
        if (!signal?.aborted) {
          setError(extractApiErrorMessage(err, 'Failed to load your tasks.'));
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [activeOrgId, assigneeId, activeTab]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadTasks(controller.signal);
    return () => controller.abort();
  }, [loadTasks]);

  async function handleStatusChange(task, nextStatus) {
    if (task.status === nextStatus) return;
    setUpdatingId(task.id);
    try {
      const updated = await updateTaskStatus(task.id, { status: nextStatus }, assigneeId);
      showToast(`Moved ${updated.task_key} to ${updated.status_label}.`);
      await loadTasks();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to update task status.'), 'error');
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            My Tasks
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Personal work queue with quick status updates and comment access.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select employee view"
            value={String(assigneeId)}
            onChange={(e) => setAssigneeId(Number(e.target.value))}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            {employees.length === 0 ? (
              <option value={String(DEMO_ACTOR_ID)}>Alex Rivera</option>
            ) : (
              employees.map((emp) => (
                <option key={emp.id} value={String(emp.id)}>
                  {emp.full_name} ({emp.employee_id})
                </option>
              ))
            )}
          </select>
          <Link
            to="/tasks/create"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Task
          </Link>
        </div>
      </header>

      <nav
        aria-label="My task tabs"
        className="flex flex-wrap items-center gap-1 border-b border-slate-200"
      >
        {MY_TASK_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
              activeTab === tab.id
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => loadTasks()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-14 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      ) : tasks.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <p className="text-sm font-medium text-slate-800">
            No tasks in this view
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Switch tabs above or assign a new task to populate this queue.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
          {tasks.map((task) => (
            <li
              key={task.id}
              className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={`/tasks/${task.id}`}
                    className="font-mono text-xs font-medium text-slate-500 hover:text-blue-700"
                  >
                    {task.task_key}
                  </Link>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-medium ${
                      TASK_PRIORITY_TEXT[task.priority] || 'text-slate-600'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        TASK_PRIORITY_DOT[task.priority] || 'bg-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    {task.priority_label}
                  </span>
                  <span className="text-xs text-slate-400">·</span>
                  <span className="text-xs text-slate-500">{task.project_name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTaskId(task.id)}
                  className="mt-1 block truncate text-left text-sm font-semibold text-slate-900 hover:text-blue-700"
                >
                  {task.title}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3 sm:shrink-0">
                <span
                  className={`text-xs tabular-nums ${
                    task.is_overdue
                      ? 'inline-flex items-center gap-1 font-semibold text-rose-600'
                      : 'text-slate-500'
                  }`}
                >
                  {task.is_overdue && (
                    <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Due {formatShortDate(task.due_date)}
                </span>

                <button
                  type="button"
                  onClick={() => setSelectedTaskId(task.id)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="tabular-nums">{task.comments_count || 0}</span>
                </button>

                <select
                  aria-label={`Update status for ${task.task_key}`}
                  disabled={updatingId === task.id}
                  value={task.status}
                  onChange={(e) => handleStatusChange(task, e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none disabled:opacity-60"
                >
                  {TASK_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </li>
          ))}
        </ul>
      )}

      <TaskDetailsPanel
        taskId={selectedTaskId}
        employees={employees}
        actorId={assigneeId}
        onClose={() => setSelectedTaskId(null)}
        onTaskUpdated={() => loadTasks()}
        onToast={showToast}
      />
    </div>
  );
}
