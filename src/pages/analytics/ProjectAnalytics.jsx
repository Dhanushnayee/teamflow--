import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, FolderKanban, PauseCircle } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { useAnalyticsRefs } from '../../hooks/useAnalyticsRefs.js';
import { getProjectAnalytics } from '../../services/analyticsService.js';
import AnalyticsSubNav from '../../components/analytics/AnalyticsSubNav.jsx';
import AnalyticsCard from '../../components/analytics/AnalyticsCard.jsx';
import AnalyticsFilters from '../../components/analytics/AnalyticsFilters.jsx';
import ExportButton from '../../components/analytics/ExportButton.jsx';
import ProjectProgressChart from '../../components/analytics/ProjectProgressChart.jsx';
import TaskStatusChart from '../../components/analytics/TaskStatusChart.jsx';
import TaskPriorityChart from '../../components/analytics/TaskPriorityChart.jsx';
import { formatMetricValue, humanizeKey } from '../../utils/analyticsHelpers.js';

const EMPTY_FILTERS = { start_date: '', end_date: '', team: 'all', priority: 'all' };

export default function ProjectAnalytics() {
  const navigate = useNavigate();
  const { activeOrgId, showToast } = useOrganization();
  const { teams } = useAnalyticsRefs(activeOrgId);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!activeOrgId) return undefined;
    const controller = new AbortController();
    setLoading(true);
    getProjectAnalytics({ ...filters, organization: activeOrgId }, 1, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setData(res);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [activeOrgId, filters]);

  const summary = data?.summary || {};
  const rows = data?.projects || [];

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Project Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Progress, milestones, priority mix, and deadline health calculated from real project data.
          </p>
        </div>
        <ExportButton
          reportType="project_performance"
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
        showProject={false}
        showEmployee={false}
        showPriority
      />

      <section className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        <AnalyticsCard label="Total Projects" value={summary.total_projects} icon={FolderKanban} />
        <AnalyticsCard label="Active" value={summary.active_projects} icon={Clock} tone="blue" />
        <AnalyticsCard label="Completed" value={summary.completed_projects} icon={CheckCircle2} tone="emerald" />
        <AnalyticsCard label="On Hold" value={summary.on_hold_projects} icon={PauseCircle} tone="amber" />
        <AnalyticsCard label="Delayed" value={summary.delayed_projects} icon={AlertTriangle} tone="rose" />
      </section>

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ProjectProgressChart
          projects={rows}
          loading={loading}
          formula={data?.formulas?.project_progress}
          onSelectProject={(id) => navigate(`/projects/${id}`)}
        />
        <TaskStatusChart
          title="Project Status Distribution"
          data={data?.status_distribution || []}
          loading={loading}
        />
        <TaskPriorityChart
          title="Projects by Priority"
          data={data?.priority_distribution || []}
          loading={loading}
        />
        <TaskStatusChart
          title="Deadline Performance"
          data={(data?.deadline_performance || []).map((d) => ({
            status: d.bucket.toLowerCase().includes('delayed')
              ? 'cancelled'
              : d.bucket.toLowerCase().includes('risk')
                ? 'on_hold'
                : 'done',
            label: d.bucket,
            count: d.count,
          }))}
          loading={loading}
        />
      </section>

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Project Breakdown ({rows.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3 text-right">Duration</th>
                <th className="px-4 py-3 text-right">Tasks</th>
                <th className="px-4 py-3 text-right">Milestones</th>
                <th className="px-4 py-3 text-right">Progress</th>
                <th className="px-4 py-3">Deadline</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium text-slate-900">
                    <Link to={`/projects/${p.id}`} className="text-blue-600 hover:underline">
                      {p.project_key} — {p.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{humanizeKey(p.status)}</td>
                  <td className="px-4 py-3 text-slate-600">{humanizeKey(p.priority)}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                    {p.duration_days !== null ? `${p.duration_days}d` : '—'}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                    {p.completed_tasks}/{p.total_tasks}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                    {p.milestones_completed}/{p.milestones_total}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums font-semibold text-slate-900">
                    {formatMetricValue(p.progress_percent, '%')}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-medium ${
                        p.deadline_status === 'delayed'
                          ? 'border-rose-200 bg-rose-50 text-rose-700'
                          : p.deadline_status === 'at_risk'
                            ? 'border-amber-200 bg-amber-50 text-amber-700'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {humanizeKey(p.deadline_status)}
                    </span>
                  </td>
                </tr>
              ))}
              {!loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    No projects match the selected filters.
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
