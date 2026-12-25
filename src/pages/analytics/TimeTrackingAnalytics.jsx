import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Timer } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { useAnalyticsRefs } from '../../hooks/useAnalyticsRefs.js';
import { getTimeTrackingAnalytics } from '../../services/analyticsService.js';
import AnalyticsSubNav from '../../components/analytics/AnalyticsSubNav.jsx';
import AnalyticsCard from '../../components/analytics/AnalyticsCard.jsx';
import AnalyticsFilters from '../../components/analytics/AnalyticsFilters.jsx';
import ExportButton from '../../components/analytics/ExportButton.jsx';
import TimeComparisonChart from '../../components/analytics/TimeComparisonChart.jsx';
import TaskStatusChart from '../../components/analytics/TaskStatusChart.jsx';

const EMPTY_FILTERS = {
  start_date: '',
  end_date: '',
  team: 'all',
  project: 'all',
  employee: 'all',
  granularity: 'weekly',
};

export default function TimeTrackingAnalytics() {
  const { activeOrgId, showToast } = useOrganization();
  const { teams, projects, employees } = useAnalyticsRefs(activeOrgId);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!activeOrgId) return undefined;
    const controller = new AbortController();
    setLoading(true);
    getTimeTrackingAnalytics({ ...filters, organization: activeOrgId }, 1, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setData(res);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [activeOrgId, filters]);

  const s = data?.summary || {};
  const deadlineSeries = (data?.deadline_breakdown || []).map((row) => ({
    status:
      row.bucket === 'On Time'
        ? 'done'
        : row.bucket === 'Completed Late'
          ? 'on_hold'
          : 'cancelled',
    label: row.bucket,
    count: row.count,
  }));

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Time Tracking & Deadlines
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Computed strictly from logged estimated/actual hours and real due dates.
          </p>
        </div>
        <ExportButton
          reportType="time_tracking"
          organizationId={activeOrgId}
          filters={filters}
          onSuccess={(m) => showToast(m)}
          onError={(m) => showToast(m, 'error')}
        />
      </header>

      <AnalyticsSubNav />

      <AnalyticsFilters
        filters={filters}
        onChange={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
        onReset={() => setFilters(EMPTY_FILTERS)}
        teams={teams}
        projects={projects}
        employees={employees}
        showGranularity
      />

      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <AnalyticsCard label="Estimated Hours" value={s.estimated_hours} suffix="h" icon={Clock} />
        <AnalyticsCard label="Actual Hours" value={s.actual_hours} suffix="h" icon={Timer} tone="blue" />
        <AnalyticsCard
          label="Time Variance"
          value={s.time_variance_hours}
          suffix="h"
          sublabel={`${s.tasks_with_both_hours ?? 0} tasks with both values`}
          icon={AlertTriangle}
          tone={s.time_variance_hours > 0 ? 'rose' : 'emerald'}
        />
        <AnalyticsCard
          label="On-Time Rate"
          value={s.on_time_rate}
          suffix="%"
          sublabel={s.avg_delay_days !== null && s.avg_delay_days !== undefined ? `Avg delay: ${s.avg_delay_days}d` : 'No delays recorded'}
          icon={CheckCircle2}
          tone="emerald"
        />
      </section>

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <TimeComparisonChart
          title="Estimated vs Actual Hours by Project"
          data={data?.by_project || []}
          xKey="label"
          loading={loading}
          formula={data?.formulas?.time_variance_hours}
        />
        <TaskStatusChart
          title="On-Time vs Late vs Overdue"
          data={deadlineSeries}
          loading={loading}
        />
      </section>

      <TimeComparisonChart
        title="Work Hours Trend"
        data={data?.trends || []}
        xKey="period"
        loading={loading}
        formula={data?.formulas?.on_time_rate}
      />
    </div>
  );
}
