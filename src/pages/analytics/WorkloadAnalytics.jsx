import { useEffect, useState } from 'react';
import { AlertTriangle, HelpCircle, Users } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { getEmployeeAnalytics, getTeamAnalytics } from '../../services/analyticsService.js';
import AnalyticsSubNav from '../../components/analytics/AnalyticsSubNav.jsx';
import AnalyticsCard from '../../components/analytics/AnalyticsCard.jsx';
import WorkloadChart from '../../components/analytics/WorkloadChart.jsx';
import { WORKLOAD_BADGE_STYLES } from '../../utils/analyticsHelpers.js';

export default function WorkloadAnalytics() {
  const { activeOrgId } = useOrganization();
  const [thresholds, setThresholds] = useState({
    overload_active: 8,
    overload_overdue: 2,
    underutilized_active: 1,
    min_sample_tasks: 2,
  });
  const [loading, setLoading] = useState(true);
  const [empData, setEmpData] = useState(null);
  const [teamData, setTeamData] = useState(null);

  useEffect(() => {
    if (!activeOrgId) return undefined;
    const controller = new AbortController();
    setLoading(true);
    Promise.all([
      getEmployeeAnalytics({ ...thresholds, organization: activeOrgId }, 1, controller.signal),
      getTeamAnalytics({ organization: activeOrgId }, 1, controller.signal),
    ])
      .then(([e, t]) => {
        if (!controller.signal.aborted) {
          setEmpData(e);
          setTeamData(t);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [activeOrgId, thresholds]);

  const employees = empData?.employees || [];
  const teams = teamData?.teams || [];
  const projectWorkload = empData?.project_workload || [];

  const overloaded = employees.filter((e) => e.workload_status === 'overloaded').length;
  const underutilized = employees.filter((e) => e.workload_status === 'underutilized').length;
  const insufficient = employees.filter((e) => e.workload_status === 'insufficient_data').length;

  const inputCls =
    'h-8 w-20 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800 tabular-nums focus:border-blue-500 focus:outline-none';

  return (
    <div className="space-y-6 pb-8">
      <header>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Workload Analytics
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Capacity distribution with configurable thresholds and minimum-sample protection.
        </p>
      </header>

      <AnalyticsSubNav />

      <div className="flex flex-wrap items-end gap-4 rounded-xl border border-slate-200 bg-white p-4">
        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
          Overload Active ≥
          <input
            type="number"
            min={1}
            value={thresholds.overload_active}
            onChange={(e) =>
              setThresholds((prev) => ({
                ...prev,
                overload_active: Math.max(1, Number(e.target.value) || 1),
              }))
            }
            className={inputCls}
          />
        </label>
        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
          Overload Overdue ≥
          <input
            type="number"
            min={1}
            value={thresholds.overload_overdue}
            onChange={(e) =>
              setThresholds((prev) => ({
                ...prev,
                overload_overdue: Math.max(1, Number(e.target.value) || 1),
              }))
            }
            className={inputCls}
          />
        </label>
        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
          Underutilized ≤
          <input
            type="number"
            min={0}
            value={thresholds.underutilized_active}
            onChange={(e) =>
              setThresholds((prev) => ({
                ...prev,
                underutilized_active: Math.max(0, Number(e.target.value) || 0),
              }))
            }
            className={inputCls}
          />
        </label>
        <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-500">
          Min Sample Tasks
          <input
            type="number"
            min={1}
            value={thresholds.min_sample_tasks}
            onChange={(e) =>
              setThresholds((prev) => ({
                ...prev,
                min_sample_tasks: Math.max(1, Number(e.target.value) || 1),
              }))
            }
            className={inputCls}
          />
        </label>
        <p className="flex-1 min-w-[220px] text-[11px] text-slate-500 leading-relaxed">
          {empData?.formulas?.workload_status}
        </p>
      </div>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <AnalyticsCard label="Overloaded Employees" value={overloaded} icon={AlertTriangle} tone="rose" />
        <AnalyticsCard label="Underutilized Employees" value={underutilized} icon={Users} tone="amber" />
        <AnalyticsCard
          label="Insufficient Data"
          value={insufficient}
          sublabel={`Below ${thresholds.min_sample_tasks} assigned tasks`}
          icon={HelpCircle}
        />
      </section>

      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <WorkloadChart
          title="Employee Workload Distribution"
          data={employees}
          nameKey="full_name"
          loading={loading}
        />
        <WorkloadChart
          title="Team Workload Distribution"
          data={teams}
          nameKey="name"
          loading={loading}
        />
      </section>

      <WorkloadChart
        title="Project Active Task Distribution"
        data={projectWorkload}
        nameKey="project"
        loading={loading}
      />

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="font-display text-sm font-semibold text-slate-900">
            Employee Capacity Classification
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3 text-right">Assigned</th>
                <th className="px-4 py-3 text-right">Active</th>
                <th className="px-4 py-3 text-right">Overdue</th>
                <th className="px-4 py-3 text-right">High/Crit Active</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {employees.map((e) => {
                const badge =
                  WORKLOAD_BADGE_STYLES[e.workload_status] ||
                  WORKLOAD_BADGE_STYLES.insufficient_data;
                return (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900">{e.full_name}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{e.assigned_tasks}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{e.pending_tasks}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-rose-600">{e.overdue_tasks}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{e.high_priority_active}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded border px-2 py-0.5 text-[11px] font-medium ${badge.className}`}>
                        {badge.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
