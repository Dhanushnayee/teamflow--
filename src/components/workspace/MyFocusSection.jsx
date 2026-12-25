import { memo } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckSquare,
  ExternalLink,
  MessageSquare,
} from 'lucide-react';
import { formatShortDate } from '../../utils/projectHelpers.js';
import {
  TASK_PRIORITY_DOT,
  TASK_PRIORITY_TEXT,
  TASK_STATUS_OPTIONS,
} from '../../utils/taskHelpers.js';
import { FOCUS_TABS } from '../../utils/workspaceHelpers.js';

function MyFocusSection({
  focusBuckets,
  activeTab,
  onTabChange,
  loading,
  updatingTaskId,
  compact,
  onStatusChange,
  onOpenTask,
}) {
  const visibleTasks = focusBuckets[activeTab] || [];

  return (
    <section
      aria-label="My Focus tasks"
      className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <CheckSquare className="h-4 w-4 text-blue-600 shrink-0 dark:text-blue-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            My Focus
          </h2>
          <span className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
            {focusBuckets.activeCount} active
          </span>
        </div>
        <Link
          to="/tasks/my-tasks"
          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
        >
          View all tasks
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>

      <div
        role="tablist"
        aria-label="Focus task filters"
        className="flex flex-wrap items-center gap-1 border-b border-slate-100 px-4 py-2 dark:border-slate-800"
      >
        {FOCUS_TABS.map((tab) => {
          const count = (focusBuckets[tab.id] || []).length;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={isActive}
              onClick={() => onTabChange(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`tabular-nums text-[11px] ${
                  tab.id === 'overdue' && count > 0
                    ? 'font-bold text-rose-600 dark:text-rose-400'
                    : isActive
                      ? 'text-blue-600 dark:text-blue-300'
                      : 'text-slate-400'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <div>
        {loading ? (
          <div className="space-y-2.5 p-5">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-14 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800"
              />
            ))}
          </div>
        ) : visibleTasks.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              No tasks in this view
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Switch tabs above or create a new task to organize your focus queue.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {visibleTasks.slice(0, 12).map((task) => (
              <li
                key={task.id}
                className={`flex flex-col gap-2.5 px-5 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between dark:hover:bg-slate-800/40 ${
                  compact ? 'py-2.5' : 'py-3.5'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <Link
                      to={`/tasks/${task.id}`}
                      className="font-mono font-semibold text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400"
                    >
                      {task.task_key}
                    </Link>
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        TASK_PRIORITY_TEXT[task.priority] || 'text-slate-600'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          TASK_PRIORITY_DOT[task.priority] || 'bg-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                      {task.priority_label || task.priority}
                    </span>
                    {task.project_name ? (
                      <>
                        <span className="text-slate-300 dark:text-slate-600">·</span>
                        <span className="truncate text-slate-500 dark:text-slate-400">
                          {task.project_name}
                        </span>
                      </>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenTask(task.id)}
                    className="mt-0.5 block max-w-full truncate text-left text-sm font-semibold text-slate-900 hover:text-blue-600 cursor-pointer dark:text-white dark:hover:text-blue-400"
                  >
                    {task.title}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 sm:shrink-0">
                  <span
                    className={`text-xs tabular-nums ${
                      task.is_overdue
                        ? 'inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {task.is_overdue ? (
                      <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : null}
                    {task.due_date ? formatShortDate(task.due_date) : 'No due date'}
                  </span>

                  <button
                    type="button"
                    onClick={() => onOpenTask(task.id)}
                    aria-label={`Open ${task.task_key} details and comments`}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="tabular-nums">{task.comments_count || 0}</span>
                  </button>

                  <select
                    aria-label={`Change status for ${task.task_key}`}
                    disabled={updatingTaskId === task.id}
                    value={task.status}
                    onChange={(e) => onStatusChange(task, e.target.value)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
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
      </div>
    </section>
  );
}

export default memo(MyFocusSection);
