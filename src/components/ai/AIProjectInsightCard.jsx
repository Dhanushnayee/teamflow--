export default function AIProjectInsightCard({ insights }) {
  if (!insights) return null;
  const facts = insights.verified_facts || {};
  const metrics = insights.calculated_metrics || {};

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Verified Facts (Database)
          </h2>
          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <dt className="text-slate-400">Project</dt>
              <dd className="font-semibold text-slate-900">{facts.project_name || '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Status</dt>
              <dd className="uppercase font-medium text-slate-800">{facts.status || '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Total Tasks</dt>
              <dd className="font-semibold text-slate-900 tabular-nums">{facts.total_tasks ?? 0}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Completed</dt>
              <dd className="font-semibold text-emerald-700 tabular-nums">{facts.completed_tasks ?? 0}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Calculated Metrics
          </h2>
          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <dt className="text-slate-400">Completion Rate</dt>
              <dd className="font-semibold text-slate-900 tabular-nums">
                {metrics.completion_rate_pct ?? 0}%
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">Overdue Tasks</dt>
              <dd className="font-semibold text-rose-600 tabular-nums">{metrics.overdue_tasks ?? 0}</dd>
            </div>
            <div>
              <dt className="text-slate-400">High / Critical Open</dt>
              <dd className="font-semibold text-amber-600 tabular-nums">
                {metrics.high_or_critical_open_tasks ?? 0}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">In Progress</dt>
              <dd className="font-semibold text-blue-600 tabular-nums">{metrics.in_progress_tasks ?? 0}</dd>
            </div>
          </dl>
        </section>
      </div>

      {insights.ai_interpretation && (
        <section className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-wide text-blue-800">
              AI Interpretations & Suggested Next Steps
            </h2>
            {insights.cached && (
              <span className="rounded bg-white px-2 py-0.5 text-[10px] font-medium text-slate-500 border border-slate-200">
                Cached analysis
              </span>
            )}
          </div>
          <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-800">
            {insights.ai_interpretation}
          </p>
          {insights.disclaimer && (
            <p className="border-t border-blue-100 pt-2 text-[11px] text-slate-500">
              {insights.disclaimer}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
