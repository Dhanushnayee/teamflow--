import { memo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const value = payload[0].value;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-sm">
      <p className="font-medium text-slate-900">{label}</p>
      <p className="mt-0.5 text-slate-600 tabular-nums">
        {value} {value === 1 ? 'task' : 'tasks'}
      </p>
    </div>
  );
}

function TaskStatusChart({ data }) {
  const totalTasks = data.reduce((sum, item) => sum + item.count, 0);

  return (
    <article className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-slate-900">
            Task Status
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Distribution by workflow stage
          </p>
        </div>
        <span className="font-mono text-xs font-medium text-slate-500 tabular-nums">
          {totalTasks} total
        </span>
      </div>

      {totalTasks > 0 ? (
        <div className="mt-4 h-[220px] min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={data}
              margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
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
              <Bar
                dataKey="count"
                radius={[6, 6, 0, 0]}
                maxBarSize={48}
                animationDuration={350}
              >
                {data.map((entry) => (
                  <Cell key={entry.key} fill={entry.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="mt-4 flex h-[220px] items-center justify-center text-xs text-slate-500">
          No tasks match the current filter selection.
        </div>
      )}
    </article>
  );
}

export default memo(TaskStatusChart);
