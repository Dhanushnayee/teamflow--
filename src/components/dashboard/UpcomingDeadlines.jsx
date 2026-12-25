import { memo } from 'react';
import { AlertCircle } from 'lucide-react';

function getPriorityTextClass(priority) {
  if (priority === 'High') return 'text-red-700 font-semibold';
  if (priority === 'Medium') return 'text-amber-700 font-medium';
  return 'text-slate-600';
}

function UpcomingDeadlines({ deadlines }) {
  return (
    <article className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-5 py-4">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-slate-900">
            Upcoming Deadlines
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Prioritized with overdue items shown first
          </p>
        </div>
        <span className="font-mono text-xs text-slate-500 tabular-nums">
          {deadlines.length} shown
        </span>
      </div>

      {deadlines.length === 0 ? (
        <div className="px-5 py-10 text-center text-xs text-slate-500">
          No upcoming deadlines match the selected filters.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-medium text-slate-500">
                <th scope="col" className="px-4 py-2.5">Task</th>
                <th scope="col" className="px-2.5 py-2.5">Project</th>
                <th scope="col" className="px-2.5 py-2.5">Assignee</th>
                <th scope="col" className="px-2.5 py-2.5">Due Date</th>
                <th scope="col" className="px-2.5 py-2.5">Priority</th>
                <th scope="col" className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {deadlines.map((task) => {
                const isOverdue = task.isOverdue && task.status !== 'completed';
                return (
                  <tr
                    key={task.id}
                    className={
                      isOverdue
                        ? 'bg-red-50/60 hover:bg-red-50 transition-colors'
                        : 'hover:bg-slate-50/70 transition-colors'
                    }
                  >
                    <td className="px-4 py-3 font-medium text-slate-900">
                      <div className="flex items-center gap-1.5">
                        {isOverdue ? (
                          <AlertCircle
                            className="h-3.5 w-3.5 shrink-0 text-red-600"
                            aria-hidden="true"
                          />
                        ) : null}
                        <span className="truncate max-w-[148px]" title={task.title}>
                          {task.title}
                        </span>
                      </div>
                    </td>
                    <td className="px-2.5 py-3 text-slate-600 whitespace-nowrap">
                      {task.projectName}
                    </td>
                    <td className="px-2.5 py-3 text-slate-700 whitespace-nowrap">
                      {task.assigneeName}
                    </td>
                    <td
                      className={`px-2.5 py-3 font-mono tabular-nums whitespace-nowrap ${
                        isOverdue
                          ? 'font-semibold text-red-700'
                          : 'text-slate-600'
                      }`}
                    >
                      {task.dueLabel}
                      {isOverdue ? ' · Overdue' : ''}
                    </td>
                    <td
                      className={`px-2.5 py-3 whitespace-nowrap ${getPriorityTextClass(
                        task.priority
                      )}`}
                    >
                      {task.priority}
                    </td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                      {task.statusLabel}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </article>
  );
}

export default memo(UpcomingDeadlines);
