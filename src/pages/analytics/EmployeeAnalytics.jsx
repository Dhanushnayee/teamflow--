import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { useAnalyticsRefs } from '../../hooks/useAnalyticsRefs.js';
import { getEmployeeAnalytics } from '../../services/analyticsService.js';
import AnalyticsSubNav from '../../components/analytics/AnalyticsSubNav.jsx';
import AnalyticsFilters from '../../components/analytics/AnalyticsFilters.jsx';
import ExportButton from '../../components/analytics/ExportButton.jsx';
import WorkloadChart from '../../components/analytics/WorkloadChart.jsx';
import { WORKLOAD_BADGE_STYLES, formatMetricValue } from '../../utils/analyticsHelpers.js';

const EMPTY_FILTERS = { start_date: '', end_date: '', team: 'all', project: 'all', employee: 'all' };

export default function EmployeeAnalytics() {
  const { activeOrgId, showToast } = useOrganization();
  const { teams, projects, employees } = useAnalyticsRefs(activeOrgId);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);

  useEffect(() => {
    if (!activeOrgId) return undefined;
    const controller = new AbortController();
    setLoading(true);
    getEmployeeAnalytics({ ...filters, organization: activeOrgId }, 1, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) setData(res);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [activeOrgId, filters]);

  const rows = data?.employees || [];

  return (
    <div className="space-y-6 pb-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Employee Performance
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Completion context paired with active load, overdue count, and high-priority complexity.
          </p>
        </div>
        <ExportButton
          reportType="employee_workload"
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
      />

      <WorkloadChart
        title="Active & Overdue Tasks by Employee"
        subtitle="Raw completion count should not be read in isolation; review active priority and overdue context below."
        data={rows}
        nameKey="full_name"
        loading={loading}
        formula={data?.formulas?.workload_status}
      />

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3 text-right">Assigned</th>
                <th className="px-4 py-3 text-right">Pending</th>
                <th className="px-4 py-3 text-right">High/Crit Active</th>
                <th className="px-4 py-3 text-right">Completed</th>
                <th className="px-4 py-3 text-right">Overdue</th>
                <th className="px-4 py-3 text-right">Est / Act Hours</th>
                <th className="px-4 py-3 text-right">Completion %</th>
                <th className="px-4 py-3">Capacity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((emp) => {
                const badge =
                  WORKLOAD_BADGE_STYLES[emp.workload_status] ||
                  WORKLOAD_BADGE_STYLES.insufficient_data;
                return (
                  <tr key={emp.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link
                        to={`/organization/employees/${emp.id}`}
                        className="font-medium text-blue-600 hover:underline"
                      >
                        {emp.full_name}
                      </Link>
                      <p className="text-[11px] text-slate-400">{emp.job_title}</p>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{emp.assigned_tasks}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{emp.pending_tasks}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{emp.high_priority_active}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-emerald-700">{emp.completed_tasks}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-rose-600">{emp.overdue_tasks}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-600">
                      {formatMetricValue(emp.estimated_hours, 'h')} / {formatMetricValue(emp.actual_hours, 'h')}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold">
                      {formatMetricValue(emp.completion_rate, '%')}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-medium ${badge.className}`}>
                        {badge.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {!loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-500">
                    No employees match the current filters.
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
