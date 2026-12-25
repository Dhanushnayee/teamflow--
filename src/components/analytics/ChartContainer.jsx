import { BarChart3 } from 'lucide-react';

export default function ChartContainer({
  title,
  subtitle = '',
  formula = '',
  loading = false,
  empty = false,
  emptyMessage = 'No records match the current filters.',
  height = 280,
  action = null,
  children,
}) {
  return (
    <section className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-display text-sm font-semibold text-slate-900">{title}</h3>
          {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>

      {loading ? (
        <div
          className="animate-pulse rounded-lg bg-slate-100"
          style={{ height }}
        />
      ) : empty ? (
        <div
          className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center"
          style={{ height }}
        >
          <BarChart3 className="h-6 w-6 text-slate-300" aria-hidden="true" />
          <p className="mt-2 text-xs text-slate-500">{emptyMessage}</p>
        </div>
      ) : (
        <div className="w-full min-w-0" style={{ height }}>
          {children}
        </div>
      )}

      {formula ? (
        <p className="mt-3 border-t border-slate-100 pt-2.5 text-[11px] text-slate-400">
          Formula: {formula}
        </p>
      ) : null}
    </section>
  );
}
