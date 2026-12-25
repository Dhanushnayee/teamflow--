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
import ChartContainer from './ChartContainer.jsx';
import { PRIORITY_COLORS, humanizeKey } from '../../utils/analyticsHelpers.js';

function TaskPriorityChart({ data = [], loading = false, title = 'Task Priority Distribution' }) {
  const chartData = data.map((d) => ({
    name: d.label || humanizeKey(d.priority),
    count: Number(d.count) || 0,
    key: d.priority,
  }));
  const hasAny = chartData.some((d) => d.count > 0);

  return (
    <ChartContainer
      title={title}
      loading={loading}
      empty={!hasAny}
      emptyMessage="No prioritized records match the current filters."
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
          <Tooltip />
          <Bar dataKey="count" radius={[6, 6, 0, 0]}>
            {chartData.map((entry) => (
              <Cell key={entry.key} fill={PRIORITY_COLORS[entry.key] || '#2563EB'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
}

export default memo(TaskPriorityChart);
