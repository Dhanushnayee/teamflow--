import { memo } from 'react';
import { formatMetricValue } from '../../utils/analyticsHelpers.js';

function AnalyticsCard({
  label,
  value,
  suffix = '',
  sublabel = '',
  icon: Icon = null,
  tone = 'slate',
}) {
  const toneClasses = {
    slate: 'bg-slate-100 text-slate-600',
    blue: 'bg-blue-50 text-blue-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600',
    rose: 'bg-rose-50 text-rose-600',
    indigo: 'bg-indigo-50 text-indigo-600',
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        {Icon ? (
          <span
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
              toneClasses[tone] || toneClasses.slate
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        ) : null}
      </div>
      <p className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
        {formatMetricValue(value, suffix)}
      </p>
      {sublabel ? (
        <p className="mt-1 text-[11px] text-slate-500 leading-snug">{sublabel}</p>
      ) : null}
    </div>
  );
}

export default memo(AnalyticsCard);
