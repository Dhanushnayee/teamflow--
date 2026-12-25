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

function TimeComparisonChart({
  data = [],
  loading = false,
  xKey = 'label',
  title = 'Estimated vs Actual Hours',
  subtitle = 'Only displays tasks where time-tracking hours were logged.',
  formula = '',
}) {
  return (
    <ChartContainer
      title={title}
      subtitle={subtitle}
      formula={formula}
      loading={loading}
      empty={data.length === 0}
      emptyMessage="No tasks with both estimated and actual hours logged yet."
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: '#475569' }} />
          <YAxis tick={{ fontSize: 11, fill: '#475569' }} unit="h" />
          <Tooltip formatter={(val) => `${val} h`} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar
            dataKey="estimated_hours"
            name="Estimated Hours"
            fill={CHART_COLORS.slate}
            radius={[4, 4, 0, 0]}
          />
          <Bar
            dataKey="actual_hours"
            name="Actual Hours"
            fill={CHART_COLORS.blue}
            radius={[4, 4, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
}

export default memo(TimeComparisonChart);
