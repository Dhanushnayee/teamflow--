import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  FolderKanban,
  Plus,
  RefreshCw,
  Users,
} from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import { getTeamsOverview } from '../../services/teamService.js';
import { formatRelativeTimestamp } from '../../utils/organizationHelpers.js';
import TeamStats from '../../components/teams/TeamStats.jsx';

const ACTION_LABELS = {
  team_created: 'Team Created',
  team_updated: 'Team Updated',
  member_added: 'Member Added',
  member_removed: 'Member Removed',
  member_role_updated: 'Role Updated',
  member_transferred: 'Member Transferred',
  leader_changed: 'Leader Updated',
};

export default function TeamsOverview() {
  const { activeOrgId, activeOrganization } = useOrganization();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadOverview = useCallback(async (orgId, signal) => {
    if (!orgId) return;
    setLoading(true);
    setError('');
    try {
      const data = await getTeamsOverview(orgId, signal);
      setOverview(data);
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
      setError(extractApiErrorMessage(err, 'Unable to load teams overview.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!activeOrgId) return undefined;
    const controller = new AbortController();
    loadOverview(activeOrgId, controller.signal);
    return () => controller.abort();
  }, [activeOrgId, loadOverview]);

  const maxDeptMembers = Math.max(
    ...(overview?.departments || []).map((d) => d.members),
    1
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Teams Overview
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {activeOrganization
              ? `Live team structure, member allocation, and activity for ${activeOrganization.name}.`
              : 'Monitor team coverage, leaders, and available employees across your organization.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/teams/directory"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <FolderKanban className="h-4 w-4" aria-hidden="true" />
            All Teams
          </Link>
          <Link
            to="/teams/create"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Create Team
          </Link>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 sm:flex-row sm:items-center"
        >
          <p className="text-sm text-rose-700">{error}</p>
          <button
            type="button"
            onClick={() => loadOverview(activeOrgId)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : null}

      <TeamStats overview={overview} loading={loading} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Teams by Department</h2>
              <Link
                to="/teams/directory"
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                Directory
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-4 space-y-3.5">
              {loading ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="h-8 animate-pulse rounded bg-slate-100" />
                ))
              ) : overview?.departments?.length ? (
                overview.departments.map((dept) => {
                  const pct = Math.round((dept.members / maxDeptMembers) * 100);
                  return (
                    <div key={dept.department}>
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium text-slate-700">{dept.department}</span>
                        <span className="text-xs text-slate-500 tabular-nums">
                          {dept.teams} {dept.teams === 1 ? 'team' : 'teams'} · {dept.members}{' '}
                          {dept.members === 1 ? 'member' : 'members'}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-indigo-600 transition-[width] duration-200"
                          style={{ width: `${Math.max(pct, 6)}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="py-6 text-sm text-slate-500">
                  Create your first team to visualize department distribution.
                </p>
              )}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-semibold text-slate-900">Team Status Summary</h2>
            <div className="mt-4 divide-y divide-slate-100 text-sm">
              <div className="flex items-center justify-between py-2.5">
                <span className="text-slate-600">Active Teams</span>
                <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                  {overview?.active_teams ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-slate-600">Inactive Teams</span>
                <span className="font-mono font-semibold text-amber-700 tabular-nums">
                  {overview?.inactive_teams ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-slate-600">Archived Teams</span>
                <span className="font-mono font-semibold text-slate-600 tabular-nums">
                  {overview?.archived_teams ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <span className="text-slate-600">Total Org Employees</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {overview?.total_employees ?? 0}
                </span>
              </div>
            </div>

            <div className="mt-4 flex gap-2 border-t border-slate-100 pt-4">
              <Link
                to="/teams/members"
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                Manage Members
              </Link>
              <Link
                to="/teams/create"
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                New Team
              </Link>
            </div>
          </section>
        </div>

        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-blue-600" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">
                Recent Team Activities
              </h2>
            </div>
            <Link
              to="/teams/directory"
              className="text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              View all teams
            </Link>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {loading ? (
              Array.from({ length: 5 }).map((_, idx) => (
                <div key={idx} className="py-3">
                  <div className="h-5 w-3/4 animate-pulse rounded bg-slate-100" />
                </div>
              ))
            ) : overview?.recent_activities?.length ? (
              overview.recent_activities.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm text-slate-800">{item.description}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {ACTION_LABELS[item.action] || item.action}
                      {item.team_name ? (
                        <>
                          {' · '}
                          <Link
                            to={`/teams/${item.team}`}
                            className="font-medium text-blue-600 hover:underline"
                          >
                            {item.team_name}
                          </Link>
                        </>
                      ) : null}
                      {' · By '}
                      {item.actor_name}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-slate-400 tabular-nums">
                    {formatRelativeTimestamp(item.created_at)}
                  </span>
                </div>
              ))
            ) : (
              <p className="py-10 text-center text-sm text-slate-500">
                No recent team activities yet.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
