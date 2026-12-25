import { Link } from 'react-router-dom';
import { Calendar, CheckCircle2, Edit2, Flag, Trash2 } from 'lucide-react';
import {
  formatShortDate,
  MILESTONE_STATUS_DOT,
  MILESTONE_STATUS_OPTIONS,
  MILESTONE_STATUS_TEXT,
} from '../../utils/projectHelpers.js';

export default function MilestoneTimeline({
  milestones = [],
  loading = false,
  showProjectLink = false,
  onStatusChange,
  onEdit,
  onDelete,
}) {
  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((idx) => (
          <div key={idx} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
        ))}
      </div>
    );
  }

  if (milestones.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 bg-white p-10 text-center">
        <Flag className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
        <p className="mt-2 text-sm font-medium text-slate-800">No milestones scheduled yet</p>
        <p className="mt-1 text-xs text-slate-500">
          Add delivery milestones to track key checkpoints and target dates.
        </p>
      </div>
    );
  }

  return (
    <ol className="relative space-y-4 border-l-2 border-slate-200 pl-6">
      {milestones.map((ms) => (
        <li key={ms.id} className="relative">
          <span
            className={`absolute -left-[31px] top-4 h-3.5 w-3.5 rounded-full border-2 border-white ${
              MILESTONE_STATUS_DOT[ms.status] || 'bg-slate-400'
            }`}
            aria-hidden="true"
          />
          <div className="rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <h3 className="text-sm font-semibold text-slate-900">{ms.title}</h3>
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                      MILESTONE_STATUS_TEXT[ms.status] || 'text-slate-600'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        MILESTONE_STATUS_DOT[ms.status] || 'bg-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    {ms.status_label || ms.status}
                  </span>
                  {ms.is_overdue && (
                    <span className="text-xs font-medium text-rose-600">Overdue</span>
                  )}
                </div>

                {showProjectLink && ms.project_name && (
                  <Link
                    to={`/projects/${ms.project}/milestones`}
                    className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline"
                  >
                    <span className="font-mono text-[11px]">{ms.project_key}</span>
                    <span>{ms.project_name}</span>
                  </Link>
                )}

                {ms.description && (
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{ms.description}</p>
                )}

                <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs text-slate-500 tabular-nums">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    Due {formatShortDate(ms.due_date)}
                  </span>
                  {ms.completed_at && (
                    <span className="inline-flex items-center gap-1.5 text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Completed {formatShortDate(ms.completed_at)}
                    </span>
                  )}
                </div>
              </div>

              {(onStatusChange || onEdit || onDelete) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {onStatusChange && (
                    <select
                      value={ms.status}
                      onChange={(e) => onStatusChange(ms, e.target.value)}
                      aria-label={`Status for ${ms.title}`}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    >
                      {MILESTONE_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  )}
                  {onEdit && (
                    <button
                      type="button"
                      onClick={() => onEdit(ms)}
                      aria-label={`Edit ${ms.title}`}
                      className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                    >
                      <Edit2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                  {onDelete && (
                    <button
                      type="button"
                      onClick={() => onDelete(ms)}
                      aria-label={`Delete ${ms.title}`}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
