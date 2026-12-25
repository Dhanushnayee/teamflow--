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
import ChartContainer from './ChartContainer.jsx';
import { CHART_COLORS } from '../../utils/analyticsHelpers.js';

function WorkloadChart({
  data = [],
  loading = false,
  title = 'Workload Distribution',
  subtitle = '',
  nameKey = 'full_name',
  formula = '',
}) {
  const chartData = data.map((row) => ({
    name: row[nameKey] || row.name || row.project || 'Item',
    Active: Number(row.pending_tasks ?? row.tasks_active ?? row.active_tasks ?? 0),
    Overdue: Number(row.overdue_tasks ?? row.tasks_overdue ?? 0),
  }));

  return (
    <ChartContainer
      title={title}
      subtitle={subtitle}
      formula={formula}
      loading={loading}
      empty={chartData.length === 0}
      emptyMessage="No workload records found."
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar dataKey="Active" fill={CHART_COLORS.indigo} radius={[4, 4, 0, 0]} />
          <Bar dataKey="Overdue" fill={CHART_COLORS.rose} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
}

export default memo(WorkloadChart);
