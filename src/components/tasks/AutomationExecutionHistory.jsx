import { CheckCircle2, Clock, MinusCircle } from 'lucide-react';
import { formatRelativeTimestamp } from '../../utils/organizationHelpers.js';

export default function AutomationExecutionHistory({
  executions = [],
  loading = false,
}) {
  if (loading) {
    return (
      <div className="space-y-2">
        <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
        <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
      </div>
    );
  }

  if (executions.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-slate-200 px-3 py-5 text-center text-xs text-slate-400">
        No executions recorded for this rule yet.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
      {executions.map((ex) => {
        const isExecuted = ex.status === 'executed';
        return (
          <li
            key={ex.id}
            className="flex items-start justify-between gap-3 px-3 py-2.5 text-xs"
          >
            <div className="flex min-w-0 items-start gap-2">
              {isExecuted ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
              ) : (
                <MinusCircle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <p className="font-medium text-slate-800">
                  <span className="font-mono font-semibold text-slate-600">
                    {ex.task_key || `Task #${ex.task_id}`}
                  </span>{' '}
                  — {ex.summary}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Trigger: {ex.trigger?.replace(/_/g, ' ')} · Status: {ex.status}
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-slate-400 tabular-nums">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {formatRelativeTimestamp(ex.executed_at)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
