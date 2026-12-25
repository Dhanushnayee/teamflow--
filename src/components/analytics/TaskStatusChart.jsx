import { memo } from 'react';
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import ChartContainer from './ChartContainer.jsx';
import { STATUS_COLORS, humanizeKey } from '../../utils/analyticsHelpers.js';

function TaskStatusChart({ data = [], loading = false, title = 'Task Status Distribution' }) {
  const chartData = data
    .filter((d) => Number(d.count) > 0)
    .map((d) => ({
      name: d.label || humanizeKey(d.status),
      value: Number(d.count),
      key: d.status,
    }));

  return (
    <ChartContainer
      title={title}
      loading={loading}
      empty={chartData.length === 0}
      emptyMessage="No records found for this status distribution."
    >
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={chartData}
            dataKey="value"
            nameKey="name"
            innerRadius={56}
            outerRadius={88}
            paddingAngle={2}
          >
            {chartData.map((entry) => (
              <Cell key={entry.key} fill={STATUS_COLORS[entry.key] || '#64748B'} />
            ))}
          </Pie>
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 11 }} />
        </PieChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
}

export default memo(TaskStatusChart);
