import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';

export default function UploadProgress({
  filename = '',
  progress = 0,
  status = 'uploading',
  error = '',
}) {
  const pct = Math.min(100, Math.max(0, Math.round(Number(progress || 0))));

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {status === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" aria-hidden="true" />
          ) : status === 'done' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
          ) : (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-600" aria-hidden="true" />
          )}
          <span className="truncate font-medium text-slate-800">{filename}</span>
        </div>
        <span className="shrink-0 font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
          {status === 'error' ? 'Failed' : `${pct}%`}
        </span>
      </div>

      <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all duration-150 ${
            status === 'error'
              ? 'bg-rose-500'
              : status === 'done'
                ? 'bg-emerald-500'
                : 'bg-blue-600'
          }`}
          style={{ width: `${status === 'error' ? 100 : pct}%` }}
        />
      </div>

      {error && <p className="text-[11px] text-rose-600">{error}</p>}
    </div>
  );
}
