import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { formatTimestamp, PROVIDER_SHORT_LABELS } from '../../utils/integrationHelpers.js';

export default function IntegrationActivityTimeline({ items = [] }) {
  if (!items.length) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-slate-500">
        No integration activity recorded yet.
      </div>
    );
  }

  return (
    <ol className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
      {items.map((entry) => {
        const failed = entry.status === 'failed';
        return (
          <li key={entry.id} className="flex items-start gap-3 px-5 py-3.5">
            {failed ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-900">
                  {PROVIDER_SHORT_LABELS[entry.provider] || entry.provider || 'System'}{' '}
                  <span className="font-mono font-normal text-slate-500">· {entry.action}</span>
                </p>
                <span className="text-[11px] tabular-nums text-slate-400">
                  {formatTimestamp(entry.created_at)}
                </span>
              </div>
              {entry.sanitized_metadata && Object.keys(entry.sanitized_metadata).length > 0 ? (
                <p className="mt-1 truncate font-mono text-[11px] text-slate-500">
                  {Object.entries(entry.sanitized_metadata)
                    .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v) : v}`)
                    .join('  ')}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
