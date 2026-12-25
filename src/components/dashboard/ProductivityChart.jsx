import { memo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
      <p className="font-medium text-slate-900">{label}</p>
      <div className="mt-1 space-y-0.5">
        {payload.map((entry) => (
          <p key={entry.dataKey} className="flex items-center justify-between gap-4 tabular-nums">
            <span className="text-slate-600">{entry.name}</span>
            <span className="font-mono font-semibold text-slate-900">
              {entry.value}
            </span>
          </p>
        ))}
      </div>
    </div>
  );
}

function ProductivityChart({ data, dateRangeLabel }) {
  return (
    <article className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-slate-900">
            Weekly Productivity
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Tasks created vs. tasks completed
          </p>
        </div>
        <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
          {dateRangeLabel}
        </span>
      </div>

      <div className="mt-4 h-[250px] min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
          >
            <defs>
              <linearGradient id="tfCreatedFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#6366f1" stopOpacity={0.18} />
                <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="tfCompletedFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#2563eb" stopOpacity={0.22} />
                <stop offset="95%" stopColor="#2563eb" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke="#e2e8f0"
            />
            <XAxis
              dataKey="period"
              tick={{ fontSize: 12, fill: '#475569' }}
              axisLine={{ stroke: '#e2e8f0' }}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fontSize: 12, fill: '#64748b' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={<CustomTooltip />} />
            <Legend
              iconType="circle"
              iconSize={8}
              wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
            />
            <Area
              type="monotone"
              dataKey="created"
              name="Tasks created"
              stroke="#6366f1"
              strokeWidth={2}
              fill="url(#tfCreatedFill)"
              animationDuration={350}
            />
            <Area
              type="monotone"
              dataKey="completed"
              name="Tasks completed"
              stroke="#2563eb"
              strokeWidth={2}
              fill="url(#tfCompletedFill)"
              animationDuration={350}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </article>
  );
}

export default memo(ProductivityChart);
