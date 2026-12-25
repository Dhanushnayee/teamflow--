import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  FolderKanban,
  ListTodo,
  TrendingUp,
  Users,
  UsersRound,
} from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { useAnalyticsRefs } from '../../hooks/useAnalyticsRefs.js';
import {
  getOverviewAnalytics,
  getProjectAnalytics,
  getTaskAnalytics,
  getTeamAnalytics,
} from '../../services/analyticsService.js';
import AnalyticsSubNav from '../../components/analytics/AnalyticsSubNav.jsx';
import AnalyticsCard from '../../components/analytics/AnalyticsCard.jsx';
import AnalyticsFilters from '../../components/analytics/AnalyticsFilters.jsx';
import ExportButton from '../../components/analytics/ExportButton.jsx';
import ProjectProgressChart from '../../components/analytics/ProjectProgressChart.jsx';
import TaskStatusChart from '../../components/analytics/TaskStatusChart.jsx';
import ProductivityChart from '../../components/analytics/ProductivityChart.jsx';
import TeamPerformanceChart from '../../components/analytics/TeamPerformanceChart.jsx';

const EMPTY_FILTERS = {
  start_date: '',
  end_date: '',
  team: 'all',
  project: 'all',
  employee: 'all',
  status: 'all',
  priority: 'all',
};

export default function AnalyticsDashboard() {
  const navigate = useNavigate();
  const { activeOrgId, showToast } = useOrganization();
  const { teams, projects, employees } = useAnalyticsRefs(activeOrgId);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [data, setData] = useState({
    overview: null,
    projects: null,
    tasks: null,
    teams: null,
  });

  useEffect(() => {
    if (!activeOrgId) return undefined;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const params = { ...filters, organization: activeOrgId };

    Promise.all([
      getOverviewAnalytics(params, 1, controller.signal),
      getProjectAnalytics(params, 1, controller.signal),
      getTaskAnalytics(params, 1, controller.signal),
      getTeamAnalytics(params, 1, controller.signal),
    ])
      .then(([overview, projData, taskData, teamData]) => {
        if (controller.signal.aborted) return;
        setData({ overview, projects: projData, tasks: taskData, teams: teamData });
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err?.response?.data?.message || 'Failed to load analytics dashboard.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [activeOrgId, filters]);

  const totals = data.overview?.totals || {};

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Analytics & Business Intelligence
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Live workspace performance computed directly from organization records.
          </p>
        </div>
        <ExportButton
          reportType="organization_summary"
          organizationId={activeOrgId}
          filters={filters}
          title="Organization Summary Report"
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
      />

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      <section className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
        <AnalyticsCard label="Organizations" value={totals.total_organizations} icon={Building2} />
        <AnalyticsCard label="Employees" value={totals.total_employees} icon={Users} tone="indigo" />
        <AnalyticsCard label="Teams" value={totals.total_teams} icon={UsersRound} tone="blue" />
        <AnalyticsCard
          label="Total Projects"
          value={totals.total_projects}
          sublabel={`${totals.active_projects ?? 0} active · ${totals.completed_projects ?? 0} completed`}
          icon={FolderKanban}
          tone="blue"
        />
        <AnalyticsCard
          label="Total Tasks"
          value={totals.total_tasks}
          sublabel={`${totals.pending_tasks ?? 0} pending · ${totals.completed_tasks ?? 0} done`}
          icon={ListTodo}
        />
        <AnalyticsCard
          label="Completion Rate"
          value={totals.avg_task_completion_rate}
          suffix="%"
          sublabel="Excludes cancelled tasks"
          icon={TrendingUp}
          tone="emerald"
        />
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <AnalyticsCard
          label="Completed Tasks"
          value={totals.completed_tasks}
          icon={CheckCircle2}
          tone="emerald"
        />
        <AnalyticsCard
          label="Pending Tasks"
          value={totals.pending_tasks}
          icon={Clock}
          tone="amber"
        />
        <AnalyticsCard
          label="Overdue Tasks"
          value={totals.overdue_tasks}
          sublabel={`${totals.delayed_projects ?? 0} delayed projects`}
          icon={AlertTriangle}
          tone="rose"
        />
      </section>

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ProjectProgressChart
          projects={data.projects?.projects || []}
          loading={loading}
          formula={data.projects?.formulas?.project_progress}
          onSelectProject={(id) => navigate(`/projects/${id}`)}
        />
        <TaskStatusChart
          data={data.tasks?.status_distribution || []}
          loading={loading}
        />
        <ProductivityChart
          data={data.tasks?.completion_trends || []}
          loading={loading}
          formula={data.tasks?.formulas?.completion_rate}
        />
        <TeamPerformanceChart
          teams={data.teams?.teams || []}
          loading={loading}
          formula={data.teams?.formulas?.tasks_per_member}
        />
      </section>
    </div>
  );
}
