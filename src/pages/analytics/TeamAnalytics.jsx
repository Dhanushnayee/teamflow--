import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, UsersRound } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { useAnalyticsRefs } from '../../hooks/useAnalyticsRefs.js';
import { getTeamAnalytics } from '../../services/analyticsService.js';
import AnalyticsSubNav from '../../components/analytics/AnalyticsSubNav.jsx';
import AnalyticsCard from '../../components/analytics/AnalyticsCard.jsx';
import AnalyticsFilters from '../../components/analytics/AnalyticsFilters.jsx';
import ExportButton from '../../components/analytics/ExportButton.jsx';
import TeamPerformanceChart from '../../components/analytics/TeamPerformanceChart.jsx';
import WorkloadChart from '../../components/analytics/WorkloadChart.jsx';
import { formatMetricValue } from '../../utils/analyticsHelpers.js';

const EMPTY_FILTERS = { start_date: '', end_date: '', team: 'all' };

export default function TeamAnalytics() {
  const { activeOrgId, showToast } = useOrganization();
  const { teams } = useAnalyticsRefs(activeOrgId);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!activeOrgId) return undefined;
    const controller = new AbortController();
    setLoading(true);
    getTeamAnalytics({ ...filters, organization: activeOrgId }, 1, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setData(res);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [activeOrgId, filters]);

  const rows = data?.teams || [];
  const totalAssigned = rows.reduce((sum, t) => sum + (t.tasks_assigned || 0), 0);
  const totalCompleted = rows.reduce((sum, t) => sum + (t.tasks_completed || 0), 0);
  const totalOverdue = rows.reduce((sum, t) => sum + (t.tasks_overdue || 0), 0);

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Team Performance Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Transparent team workload, task completion, and activity metrics with no fabricated scores.
          </p>
        </div>
        <ExportButton
          reportType="team_performance"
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
      />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <AnalyticsCard label="Teams Analyzed" value={rows.length} sublabel={`${totalAssigned} assigned tasks`} icon={UsersRound} tone="blue" />
        <AnalyticsCard label="Tasks Completed" value={totalCompleted} icon={CheckCircle2} tone="emerald" />
        <AnalyticsCard label="Tasks Overdue" value={totalOverdue} icon={AlertTriangle} tone="rose" />
      </section>

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <TeamPerformanceChart teams={rows} loading={loading} formula={data?.formulas?.completion_rate} />
        <WorkloadChart
          title="Team Active vs Overdue Workload"
          data={rows}
          nameKey="name"
          loading={loading}
          formula={data?.formulas?.tasks_per_member}
        />
      </section>

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Team</th>
                <th className="px-4 py-3 text-right">Members</th>
                <th className="px-4 py-3 text-right">Assigned</th>
                <th className="px-4 py-3 text-right">Active</th>
                <th className="px-4 py-3 text-right">Completed</th>
                <th className="px-4 py-3 text-right">Overdue</th>
                <th className="px-4 py-3 text-right">Active / Member</th>
                <th className="px-4 py-3 text-right">Completion %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((t) => (
                <tr key={t.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-medium">
                    <Link to={`/teams/${t.id}`} className="text-blue-600 hover:underline">
                      {t.name}
                    </Link>
                    {t.excessive_pending ? (
                      <span className="ml-2 rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] text-rose-700">
                        High Pending Load
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{t.member_count}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{t.tasks_assigned}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{t.tasks_active}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-emerald-700">{t.tasks_completed}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-rose-600">{t.tasks_overdue}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatMetricValue(t.tasks_per_member)}</td>
                  <td className="px-4 py-3 text-right tabular-nums font-semibold">
                    {formatMetricValue(t.completion_rate, '%')}
                  </td>
                </tr>
              ))}
              {!loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    No teams match the current filters.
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
