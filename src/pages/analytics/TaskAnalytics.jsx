import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, ListTodo, TrendingUp } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { useAnalyticsRefs } from '../../hooks/useAnalyticsRefs.js';
import { getTaskAnalytics } from '../../services/analyticsService.js';
import AnalyticsSubNav from '../../components/analytics/AnalyticsSubNav.jsx';
import AnalyticsCard from '../../components/analytics/AnalyticsCard.jsx';
import AnalyticsFilters from '../../components/analytics/AnalyticsFilters.jsx';
import ExportButton from '../../components/analytics/ExportButton.jsx';
import TaskStatusChart from '../../components/analytics/TaskStatusChart.jsx';
import TaskPriorityChart from '../../components/analytics/TaskPriorityChart.jsx';
import ProductivityChart from '../../components/analytics/ProductivityChart.jsx';
import { humanizeKey } from '../../utils/analyticsHelpers.js';

const EMPTY_FILTERS = {
  start_date: '',
  end_date: '',
  team: 'all',
  project: 'all',
  employee: 'all',
  status: 'all',
  priority: 'all',
  granularity: 'weekly',
};

export default function TaskAnalytics() {
  const { activeOrgId, showToast } = useOrganization();
  const { teams, projects, employees } = useAnalyticsRefs(activeOrgId);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!activeOrgId) return undefined;
    const controller = new AbortController();
    setLoading(true);
    getTaskAnalytics({ ...filters, organization: activeOrgId }, 1, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setData(res);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [activeOrgId, filters]);

  const s = data?.summary || {};
  const overdue = data?.overdue_tasks || [];

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Task Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Workflow distribution, creation vs completion trends, and overdue task tracking.
          </p>
        </div>
        <ExportButton
          reportType="task_completion"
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
        showStatus
        showPriority
        showGranularity
      />

      <section className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <AnalyticsCard label="Total Tasks" value={s.total_tasks} icon={ListTodo} />
        <AnalyticsCard label="Completed" value={s.completed_tasks} icon={CheckCircle2} tone="emerald" />
        <AnalyticsCard label="Overdue" value={s.overdue_tasks} icon={AlertTriangle} tone="rose" />
        <AnalyticsCard label="Completion Rate" value={s.completion_rate} suffix="%" icon={TrendingUp} tone="blue" />
        <AnalyticsCard
          label="Avg Completion Time"
          value={s.avg_completion_hours}
          suffix="h"
          sublabel="Proxy: updated_at - created_at"
          icon={Clock}
          tone="indigo"
        />
      </section>

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <TaskStatusChart data={data?.status_distribution || []} loading={loading} />
        <TaskPriorityChart data={data?.priority_distribution || []} loading={loading} />
      </section>

      <ProductivityChart
        data={data?.completion_trends || []}
        loading={loading}
        title={`Task Trends (${humanizeKey(filters.granularity)})`}
        formula={data?.formulas?.completion_rate}
      />

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Overdue Tasks ({overdue.length})
          </h2>
          <ExportButton
            reportType="overdue_tasks"
            organizationId={activeOrgId}
            filters={filters}
            title="Overdue Task Report"
            onSuccess={(m) => showToast(m)}
            onError={(m) => showToast(m, 'error')}
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Task</th>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Assignee</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Due Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {overdue.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium">
                    <Link to={`/tasks/${t.id}`} className="text-blue-600 hover:underline">
                      {t.task_key}: {t.title}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{t.project_name}</td>
                  <td className="px-4 py-3 text-slate-600">{t.assignee_name}</td>
                  <td className="px-4 py-3 text-slate-600">{humanizeKey(t.priority)}</td>
                  <td className="px-4 py-3 tabular-nums text-rose-600 font-medium">{t.due_date}</td>
                </tr>
              ))}
              {overdue.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                    No overdue tasks match the current filters.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
