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
import { CHART_COLORS } from '../../utils/analyticsHelpers.js';

function ProjectProgressChart({ projects = [], loading = false, onSelectProject, formula = '' }) {
  const data = projects
    .filter((p) => p.progress_percent !== null && p.progress_percent !== undefined)
    .map((p) => ({
      id: p.id,
      name: p.project_key || p.name.slice(0, 12),
      fullName: p.name,
      progress: p.progress_percent,
      source: p.progress_source,
      deadline_status: p.deadline_status,
    }));

  return (
    <ChartContainer
      title="Project Progress Comparison"
      subtitle="Click a bar to open project details."
      formula={formula}
      loading={loading}
      empty={data.length === 0}
      emptyMessage="No projects have enough task or milestone records yet."
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} unit="%" />
          <Tooltip
            formatter={(value, _name, item) => [
              `${value}% (${item?.payload?.source})`,
              item?.payload?.fullName || 'Progress',
            ]}
          />
          <Bar
            dataKey="progress"
            radius={[6, 6, 0, 0]}
            onClick={(bar) => bar?.id && onSelectProject?.(bar.id)}
            className="cursor-pointer"
          >
            {data.map((entry) => (
              <Cell
                key={entry.id}
                fill={
                  entry.deadline_status === 'delayed'
                    ? CHART_COLORS.rose
                    : entry.deadline_status === 'completed'
                      ? CHART_COLORS.emerald
                      : CHART_COLORS.blue
                }
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
}

export default memo(ProjectProgressChart);
