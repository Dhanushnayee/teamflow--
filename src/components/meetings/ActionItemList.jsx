import { Link } from 'react-router-dom';
import { ArrowUpRight, Calendar, PlusCircle } from 'lucide-react';
import { ACTION_ITEM_STATUS_STYLES } from '../../utils/meetingHelpers.js';

const PRIORITY_STYLES = {
  URGENT: 'text-rose-700 bg-rose-50 border-rose-200',
  HIGH: 'text-amber-700 bg-amber-50 border-amber-200',
  MEDIUM: 'text-blue-700 bg-blue-50 border-blue-200',
  LOW: 'text-slate-600 bg-slate-50 border-slate-200',
};

export default function ActionItemList({
  items = [],
  busyId = null,
  onCreateTask,
  onStatusChange,
}) {
  if (!items.length) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-xs text-slate-500">
        No action items recorded for this meeting yet.
      </div>
    );
  }

  return (
    <ul className="space-y-3">
      {items.map((item) => {
        const effStatus = item.effective_status || item.status || 'OPEN';
        const statusStyle =
          ACTION_ITEM_STATUS_STYLES[effStatus] || ACTION_ITEM_STATUS_STYLES.OPEN;
        const prioStyle =
          PRIORITY_STYLES[String(item.priority || 'MEDIUM').toUpperCase()] ||
          PRIORITY_STYLES.MEDIUM;
        const isBusy = busyId === item.id;

        return (
          <li
            key={item.id}
            className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${statusStyle}`}>
                    {effStatus.replace('_', ' ')}
                  </span>
                  <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${prioStyle}`}>
                    {item.priority || 'MEDIUM'}
                  </span>
                  {item.due_date && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 tabular-nums">
                      <Calendar className="h-3 w-3" aria-hidden="true" />
                      Due {item.due_date}
                    </span>
                  )}
                </div>
                <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
                {item.description && (
                  <p className="text-xs text-slate-600">{item.description}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {item.linked_task ? (
                  <Link
                    to={`/tasks/${item.linked_task}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                  >
                    {item.linked_task_key || `Task #${item.linked_task}`}
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onCreateTask?.(item.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                  >
                    <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    {isBusy ? 'Creating...' : 'Create Task'}
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span>
                  Owner:{' '}
                  <strong className="font-medium text-slate-700">
                    {item.assigned_to_name || 'Unassigned'}
                  </strong>
                </span>
                {item.project_name && <span>Project: {item.project_name}</span>}
                {item.team_name && <span>Team: {item.team_name}</span>}
              </div>
              {onStatusChange && !item.linked_task && (
                <select
                  aria-label={`Status for ${item.title}`}
                  value={item.status || 'OPEN'}
                  onChange={(e) => onStatusChange(item.id, e.target.value)}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700"
                >
                  <option value="OPEN">Open</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="DONE">Done</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
