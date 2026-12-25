import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Eye,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { getInitials } from '../../utils/organizationHelpers.js';
import { formatShortDate } from '../../utils/projectHelpers.js';
import {
  TASK_PRIORITY_DOT,
  TASK_PRIORITY_TEXT,
  TASK_STATUS_DOT,
  TASK_STATUS_TEXT,
} from '../../utils/taskHelpers.js';

export default function TaskTable({
  tasks = [],
  loading = false,
  page = 1,
  totalPages = 1,
  totalCount = 0,
  onPageChange,
  onSelectTask,
  onDeleteTask,
}) {
  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-10 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      </div>
    );
  }

  if (tasks.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
        <p className="text-sm font-medium text-slate-800">No tasks match your filters</p>
        <p className="mt-1 text-xs text-slate-500">
          Try clearing a filter or create a new task to get started.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <th className="px-3 py-3 whitespace-nowrap">Task ID</th>
              <th className="px-3 py-3">Task</th>
              <th className="px-3 py-3 whitespace-nowrap">Project</th>
              <th className="px-3 py-3 whitespace-nowrap">Assignee</th>
              <th className="px-3 py-3 whitespace-nowrap">Priority</th>
              <th className="px-3 py-3 whitespace-nowrap">Status</th>
              <th className="px-3 py-3 whitespace-nowrap">Due Date</th>
              <th className="px-3 py-3 whitespace-nowrap">Updated</th>
              <th className="px-3 py-3 text-right whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {tasks.map((task) => (
              <tr
                key={task.id}
                className="transition-colors hover:bg-slate-50/80"
              >
                <td className="px-3 py-3 align-middle whitespace-nowrap">
                  <Link
                    to={`/tasks/${task.id}`}
                    className="font-mono text-xs font-medium text-slate-600 hover:text-blue-700"
                  >
                    {task.task_key}
                  </Link>
                </td>
                <td className="max-w-[240px] px-3 py-3 align-middle">
                  <button
                    type="button"
                    onClick={() => onSelectTask?.(task)}
                    className="line-clamp-1 text-left font-medium text-slate-900 hover:text-blue-700"
                  >
                    {task.title}
                  </button>
                </td>
                <td className="px-3 py-3 align-middle whitespace-nowrap">
                  <Link
                    to={`/projects/${task.project}`}
                    className="text-xs font-medium text-slate-600 hover:text-blue-700"
                  >
                    {task.project_name || '—'}
                  </Link>
                </td>
                <td className="px-3 py-3 align-middle whitespace-nowrap">
                  {task.assignee_details ? (
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-700">
                        {getInitials(task.assignee_details.full_name)}
                      </span>
                      <span className="text-xs text-slate-700">
                        {task.assignee_details.full_name}
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400">Unassigned</span>
                  )}
                </td>
                <td className="px-3 py-3 align-middle whitespace-nowrap">
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-medium ${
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
                </td>
                <td className="px-3 py-3 align-middle whitespace-nowrap">
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                      TASK_STATUS_TEXT[task.status] || 'text-slate-600'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        TASK_STATUS_DOT[task.status] || 'bg-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    {task.status_label || task.status}
                  </span>
                </td>
                <td className="px-3 py-3 align-middle whitespace-nowrap tabular-nums">
                  {task.due_date ? (
                    <span
                      className={`inline-flex items-center gap-1 text-xs ${
                        task.is_overdue
                          ? 'font-semibold text-rose-600'
                          : 'text-slate-600'
                      }`}
                    >
                      {task.is_overdue && (
                        <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {formatShortDate(task.due_date)}
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400">—</span>
                  )}
                </td>
                <td className="px-3 py-3 align-middle text-xs text-slate-500 whitespace-nowrap tabular-nums">
                  {formatShortDate(task.updated_at)}
                </td>
                <td className="px-3 py-3 align-middle text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1">
                    <Link
                      to={`/tasks/${task.id}`}
                      aria-label={`Open ${task.task_key}`}
                      className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-blue-700"
                    >
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    {onDeleteTask && (
                      <button
                        type="button"
                        onClick={() => onDeleteTask(task)}
                        aria-label={`Delete ${task.task_key}`}
                        className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/50 px-4 py-2.5 text-xs text-slate-600">
          <p className="tabular-nums">
            Showing page <span className="font-semibold text-slate-900">{page}</span> of{' '}
            <span className="font-semibold text-slate-900">{totalPages}</span> ({totalCount}{' '}
            tasks)
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange?.(page - 1)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Prev
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange?.(page + 1)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
