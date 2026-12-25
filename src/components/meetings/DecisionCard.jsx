import { Link } from 'react-router-dom';
import { Check, History, X } from 'lucide-react';
import { DECISION_STATUS_STYLES } from '../../utils/meetingHelpers.js';

export default function DecisionCard({
  decision,
  canApprove = false,
  onApprove,
  onReject,
  onSupersede,
  busy = false,
}) {
  const badgeStyle =
    DECISION_STATUS_STYLES[decision.status] || DECISION_STATUS_STYLES.PROPOSED;
  const history = Array.isArray(decision.history) ? decision.history : [];

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${badgeStyle}`}
            >
              {decision.status}
            </span>
            {decision.decision_date && (
              <span className="text-[11px] text-slate-400 tabular-nums">
                {decision.decision_date}
              </span>
            )}
          </div>
          <h3 className="text-sm font-semibold text-slate-900">{decision.title}</h3>
        </div>

        {canApprove && decision.status === 'PROPOSED' && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={busy}
              onClick={() => onApprove?.(decision.id)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Approve
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onReject?.(decision.id)}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Reject
            </button>
          </div>
        )}
        {canApprove && decision.status === 'APPROVED' && onSupersede && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onSupersede(decision.id)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            Mark Superseded
          </button>
        )}
      </div>

      {decision.description && (
        <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-line">
          {decision.description}
        </p>
      )}

      {decision.reasoning && (
        <div className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            Reasoning
          </p>
          <p className="mt-0.5 text-xs text-slate-600 whitespace-pre-line">
            {decision.reasoning}
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
        {decision.owner_name && (
          <span>
            Owner: <strong className="font-medium text-slate-700">{decision.owner_name}</strong>
          </span>
        )}
        {decision.meeting && (
          <Link
            to={`/meetings/${decision.meeting}`}
            className="text-blue-600 hover:underline"
          >
            {decision.meeting_title || `Meeting #${decision.meeting}`}
          </Link>
        )}
        {decision.project_name && (
          <span className="text-slate-600">{decision.project_name}</span>
        )}
        {decision.team_name && (
          <span className="text-slate-600">{decision.team_name}</span>
        )}
      </div>

      {Array.isArray(decision.linked_task_ids) && decision.linked_task_ids.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-slate-400">Linked tasks:</span>
          {decision.linked_task_ids.map((tid) => (
            <Link
              key={tid}
              to={`/tasks/${tid}`}
              className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 font-medium text-blue-700 hover:bg-blue-100"
            >
              Task #{tid}
            </Link>
          ))}
        </div>
      )}

      {history.length > 0 && (
        <div className="border-t border-slate-100 pt-2.5">
          <p className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            <History className="h-3 w-3" aria-hidden="true" />
            Decision History
          </p>
          <ul className="space-y-0.5 text-[11px] text-slate-500">
            {history.slice(-4).map((entry, idx) => (
              <li key={`${entry.at}-${idx}`} className="tabular-nums">
                <strong className="font-medium text-slate-700">{entry.actor || 'System'}</strong>{' '}
                {entry.action} ({entry.status}) · {String(entry.at || '').slice(0, 16).replace('T', ' ')}
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  );
}
