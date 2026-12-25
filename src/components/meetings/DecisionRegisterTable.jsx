import { Link } from 'react-router-dom';
import { Check, X } from 'lucide-react';
import { DECISION_STATUS_STYLES } from '../../utils/meetingHelpers.js';

export default function DecisionRegisterTable({
  decisions = [],
  canApprove = false,
  onSelect,
  selectedId = null,
  onApprove,
  onReject,
  busy = false,
}) {
  if (!decisions.length) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-xs text-slate-500">
        No decisions match the active filters.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
        <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-3">Decision</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Owner</th>
            <th className="px-4 py-3">Scope</th>
            <th className="px-4 py-3">Date</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {decisions.map((d) => {
            const badgeStyle =
              DECISION_STATUS_STYLES[d.status] || DECISION_STATUS_STYLES.PROPOSED;
            const active = selectedId === d.id;
            return (
              <tr
                key={d.id}
                onClick={() => onSelect?.(d)}
                className={`transition-colors cursor-pointer ${
                  active ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                }`}
              >
                <td className="px-4 py-3 max-w-xs">
                  <p className="font-semibold text-slate-900 truncate">{d.title}</p>
                  {d.meeting && (
                    <Link
                      to={`/meetings/${d.meeting}`}
                      onClick={(e) => e.stopPropagation()}
                      className="text-[11px] text-blue-600 hover:underline"
                    >
                      {d.meeting_title || `Meeting #${d.meeting}`}
                    </Link>
                  )}
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${badgeStyle}`}
                  >
                    {d.status}
                  </span>
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                  {d.owner_name || '—'}
                </td>
                <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                  {d.project_name || d.team_name || 'Organization'}
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-slate-500 tabular-nums">
                  {d.decision_date || String(d.created_at || '').slice(0, 10)}
                </td>
                <td
                  className="px-4 py-3 text-right whitespace-nowrap"
                  onClick={(e) => e.stopPropagation()}
                >
                  {canApprove && d.status === 'PROPOSED' ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onApprove?.(d.id)}
                        title="Approve decision"
                        className="rounded-md border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onReject?.(d.id)}
                        title="Reject decision"
                        className="rounded-md border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <span className="text-[11px] text-slate-400">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
