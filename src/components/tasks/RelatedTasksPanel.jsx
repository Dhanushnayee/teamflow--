import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { formatShortDate } from '../../utils/projectHelpers.js';
import { TASK_PRIORITY_DOT, TASK_STATUS_DOT } from '../../utils/taskHelpers.js';

export default function RelatedTasksPanel({ tasks = [] }) {
  if (tasks.length === 0) {
    return (
      <p className="text-xs text-slate-400">
        No other tasks in this project yet.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-slate-100">
      {tasks.map((item) => (
        <li key={item.id} className="py-2 first:pt-0 last:pb-0">
          <Link
            to={`/tasks/${item.id}`}
            className="group flex items-start justify-between gap-2 rounded-md px-1 py-1 transition-colors hover:bg-slate-50"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                <span className="font-mono font-semibold">{item.task_key}</span>
                <span
                  className={`h-1.5 w-1.5 rounded-full ${TASK_STATUS_DOT[item.status] || 'bg-slate-400'}`}
                  aria-hidden="true"
                />
                <span className="capitalize">{item.status?.replace(/_/g, ' ')}</span>
              </div>
              <p className="truncate text-xs font-medium text-slate-800 group-hover:text-blue-700">
                {item.title}
              </p>
              <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1 capitalize">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${TASK_PRIORITY_DOT[item.priority] || 'bg-slate-400'}`}
                    aria-hidden="true"
                  />
                  {item.priority}
                </span>
                {item.due_date && (
                  <span className="tabular-nums">{formatShortDate(item.due_date)}</span>
                )}
              </div>
            </div>
            <ArrowUpRight className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-300 group-hover:text-blue-600" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
