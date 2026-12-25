import { RotateCcw } from 'lucide-react';
import { formatTimestamp, getDeliveryStatusMeta } from '../../utils/integrationHelpers.js';

export default function WebhookDeliveryTable({ deliveries = [], onRetry, retrying = false }) {
  if (!deliveries.length) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
        No deliveries recorded for this webhook yet.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
        <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-2.5">Delivery ID</th>
            <th className="px-4 py-2.5">Event</th>
            <th className="px-4 py-2.5">Status</th>
            <th className="px-4 py-2.5">HTTP</th>
            <th className="px-4 py-2.5">Attempts</th>
            <th className="px-4 py-2.5">Timestamp</th>
            <th className="px-4 py-2.5">Details</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {deliveries.map((d) => {
            const meta = getDeliveryStatusMeta(d.status);
            return (
              <tr key={d.id} className="hover:bg-slate-50/60">
                <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-slate-600">
                  {d.delivery_id}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-slate-800">
                  {d.event_type}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5">
                  <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}>
                    {meta.label}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-slate-700">
                  {d.response_status ?? '—'}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-slate-700">
                  {d.attempt_count}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 tabular-nums text-slate-600">
                  {formatTimestamp(d.last_attempt_at || d.created_at)}
                </td>
                <td className="px-4 py-2.5">
                  {d.status === 'failed' ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-rose-700">{d.sanitized_error || 'Failed'}</span>
                      {onRetry && d.attempt_count < 5 ? (
                        <button
                          type="button"
                          onClick={() => onRetry(d.id)}
                          disabled={retrying}
                          className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Retry
                        </button>
                      ) : null}
                    </div>
                  ) : (
                    <span className="text-slate-400">OK</span>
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
