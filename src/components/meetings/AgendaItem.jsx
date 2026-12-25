import { ArrowDown, ArrowUp, CheckCircle2, Trash2 } from 'lucide-react';
import { AGENDA_STATUS_OPTIONS } from '../../utils/meetingHelpers.js';

export default function AgendaItem({
  item,
  index,
  total,
  onUpdate,
  onDelete,
  onMove,
}) {
  const isCompleted = item.status === 'COMPLETED';

  return (
    <li className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
              #{index + 1}
            </span>
            <h3 className={`text-sm font-semibold ${isCompleted ? 'line-through text-slate-400' : 'text-slate-900'}`}>
              {item.title}
            </h3>
            <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 tabular-nums">
              {item.duration_minutes} min
            </span>
          </div>
          {item.description && <p className="text-xs text-slate-600">{item.description}</p>}
          <p className="text-[11px] text-slate-500">
            Presenter: <span className="font-medium text-slate-700">{item.presenter_name || 'Unassigned'}</span>
          </p>
          {item.notes && (
            <p className="rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-600">
              Notes: {item.notes}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            aria-label={`Status for ${item.title}`}
            value={item.status}
            onChange={(e) => onUpdate?.(item.id, { status: e.target.value })}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
          >
            {AGENDA_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>

          {!isCompleted && (
            <button
              type="button"
              onClick={() => onUpdate?.(item.id, { status: 'COMPLETED' })}
              aria-label={`Mark ${item.title} completed`}
              className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onMove?.(index, -1)}
            disabled={index === 0}
            aria-label={`Move ${item.title} up`}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 disabled:opacity-30 cursor-pointer"
          >
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onMove?.(index, 1)}
            disabled={index >= total - 1}
            aria-label={`Move ${item.title} down`}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 disabled:opacity-30 cursor-pointer"
          >
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onDelete?.(item.id)}
            aria-label={`Delete ${item.title}`}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </li>
  );
}
