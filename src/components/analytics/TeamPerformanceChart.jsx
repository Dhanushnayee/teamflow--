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

function TeamPerformanceChart({ teams = [], loading = false, formula = '' }) {
  const data = teams.map((t) => ({
    name: t.name,
    Active: t.tasks_active,
    Completed: t.tasks_completed,
    Overdue: t.tasks_overdue,
  }));

  return (
    <ChartContainer
      title="Team Task Breakdown"
      subtitle="Active, completed, and overdue tasks per team (no fabricated score)."
      formula={formula}
      loading={loading}
      empty={data.length === 0}
      emptyMessage="No teams match the current filters."
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar dataKey="Active" fill={CHART_COLORS.blue} radius={[4, 4, 0, 0]} />
          <Bar dataKey="Completed" fill={CHART_COLORS.emerald} radius={[4, 4, 0, 0]} />
          <Bar dataKey="Overdue" fill={CHART_COLORS.rose} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
}

export default memo(TeamPerformanceChart);
