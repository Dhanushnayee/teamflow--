import { memo } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import ChartContainer from './ChartContainer.jsx';
import { CHART_COLORS } from '../../utils/analyticsHelpers.js';

function ProductivityChart({
  data = [],
  loading = false,
  title = 'Task Creation vs Completion & Overdue',
  subtitle = '',
  formula = '',
}) {
  return (
    <ChartContainer
      title={title}
      subtitle={subtitle}
      formula={formula}
      loading={loading}
      empty={data.length === 0}
      emptyMessage="No trend periods found for the selected filters."
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#475569' }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Line
            type="monotone"
            dataKey="created"
            name="Created"
            stroke={CHART_COLORS.blue}
            strokeWidth={2}
            dot={{ r: 3 }}
          />
          <Line
            type="monotone"
            dataKey="completed"
            name="Completed"
            stroke={CHART_COLORS.emerald}
            strokeWidth={2}
            dot={{ r: 3 }}
          />
          <Line
            type="monotone"
            dataKey="overdue"
            name="Overdue"
            stroke={CHART_COLORS.rose}
            strokeWidth={2}
            dot={{ r: 3 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
}

export default memo(ProductivityChart);
