import { formatTimestamp } from '../../utils/integrationHelpers.js';

export default function SyncHistoryTable({ logs = [] }) {
  if (!logs.length) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500">
        No synchronization runs recorded yet.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
        <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-3">Completed</th>
            <th className="px-4 py-3">Direction</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Summary</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {logs.map((row) => (
            <tr key={row.id} className="hover:bg-slate-50/60">
              <td className="whitespace-nowrap px-4 py-3 tabular-nums text-slate-700">
                {formatTimestamp(row.completed_at)}
              </td>
              <td className="whitespace-nowrap px-4 py-3 capitalize text-slate-600">
                {String(row.direction || 'export').replace(/_/g, ' ')}
              </td>
              <td className="whitespace-nowrap px-4 py-3">
                <span
                  className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                    row.status === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-rose-200 bg-rose-50 text-rose-700'
                  }`}
                >
                  {row.status}
                </span>
              </td>
              <td className="px-4 py-3 text-slate-600">
                {row.error_message ? (
                  <span className="text-rose-700">{row.error_message}</span>
                ) : (
                  <span className="font-mono text-[11px] text-slate-600">
                    {Object.entries(row.stats || {})
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(' · ') || 'OK'}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
