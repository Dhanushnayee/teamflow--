import { memo } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight } from 'lucide-react';

function MyTasksWidget({ summary }) {
  return (
    <article className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white">
      <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-5 py-4">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-slate-900">
            My Tasks
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Assigned directly to you
          </p>
        </div>
        <Link
          to="/tasks"
          className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 whitespace-nowrap shrink-0"
        >
          <span>View All Tasks</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="grid grid-cols-3 divide-x divide-slate-200 border-b border-slate-200 bg-slate-50/70">
        <div className="px-4 py-3 text-center">
          <p className="font-display text-xl font-bold text-slate-900 tabular-nums">
            {summary.pending}
          </p>
          <p className="text-[11px] font-medium text-slate-500">Pending</p>
        </div>
        <div className="px-4 py-3 text-center">
          <p className="font-display text-xl font-bold text-blue-700 tabular-nums">
            {summary.inProgress}
          </p>
          <p className="text-[11px] font-medium text-slate-500">In Progress</p>
        </div>
        <div className="px-4 py-3 text-center">
          <p className="font-display text-xl font-bold text-emerald-700 tabular-nums">
            {summary.completed}
          </p>
          <p className="text-[11px] font-medium text-slate-500">Completed</p>
        </div>
      </div>

      {summary.items.length === 0 ? (
        <div className="px-5 py-10 text-center text-xs text-slate-500">
          No assigned tasks match the selected filters.
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {summary.items.map((task) => {
            const isOverdue = task.isOverdue && task.status !== 'completed';
            return (
              <li
                key={task.id}
                className="flex items-start justify-between gap-3 px-5 py-3 hover:bg-slate-50/70 transition-colors"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-slate-900 sm:text-[13px]">
                    {isOverdue ? (
                      <AlertCircle
                        className="h-3.5 w-3.5 shrink-0 text-red-600"
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className="truncate">{task.title}</span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    <span>{task.projectName}</span>
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    <span>{task.statusLabel}</span>
                  </p>
                </div>
                <span
                  className={`shrink-0 font-mono text-[11px] tabular-nums whitespace-nowrap ${
                    isOverdue ? 'font-semibold text-red-700' : 'text-slate-500'
                  }`}
                >
                  {task.dueLabel}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}

export default memo(MyTasksWidget);
