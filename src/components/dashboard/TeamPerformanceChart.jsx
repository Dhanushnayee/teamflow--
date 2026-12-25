import { memo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

function CustomTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const fullName = payload[0]?.payload?.fullName || '';
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
      <p className="font-medium text-slate-900">{fullName}</p>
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

function TeamPerformanceChart({ data }) {
  return (
    <article className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-slate-900">
            Team Performance
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Assigned vs. completed tasks per member
          </p>
        </div>
        <span className="font-mono text-xs font-medium text-slate-500 tabular-nums">
          {data.length} {data.length === 1 ? 'member' : 'members'}
        </span>
      </div>

      {data.length > 0 ? (
        <div className="mt-4 h-[250px] min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
              barGap={4}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="#e2e8f0"
              />
              <XAxis
                dataKey="name"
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
              <Tooltip
                cursor={{ fill: '#f1f5f9' }}
                content={<CustomTooltip />}
              />
              <Legend
                iconType="circle"
                iconSize={8}
                wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
              />
              <Bar
                dataKey="assigned"
                name="Assigned"
                fill="#94a3b8"
                radius={[4, 4, 0, 0]}
                maxBarSize={22}
                animationDuration={350}
              />
              <Bar
                dataKey="completed"
                name="Completed"
                fill="#2563eb"
                radius={[4, 4, 0, 0]}
                maxBarSize={22}
                animationDuration={350}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="mt-4 flex h-[250px] items-center justify-center text-xs text-slate-500">
          No member activity matches the selected filters.
        </div>
      )}
    </article>
  );
}

export default memo(TeamPerformanceChart);
