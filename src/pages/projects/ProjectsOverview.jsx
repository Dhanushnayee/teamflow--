import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, CalendarClock, FolderPlus, Layers } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import { getProjectsStatistics } from '../../services/projectService.js';
import {
  formatShortDate,
  PROJECT_PRIORITY_CHART_COLORS,
  PROJECT_PRIORITY_DOT,
  PROJECT_PRIORITY_TEXT,
  PROJECT_STATUS_CHART_COLORS,
} from '../../utils/projectHelpers.js';
import ProjectStats from '../../components/projects/ProjectStats.jsx';
import ProjectActivityFeed from '../../components/projects/ProjectActivityFeed.jsx';

export default function ProjectsOverview() {
  const { activeOrgId, activeOrganization } = useOrganization();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      try {
        const data = await getProjectsStatistics(activeOrgId, signal);
        setStats(data);
      } catch (err) {
        if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
        if (!signal?.aborted) {
          setError(extractApiErrorMessage(err, 'Unable to load project statistics.'));
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [activeOrgId]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadStats(controller.signal);
    return () => controller.abort();
  }, [loadStats]);

  const statusData = (stats?.status_distribution || []).filter((item) => item.count > 0);
  const priorityData = stats?.priority_distribution || [];
  const msSummary = stats?.milestones_summary || {
    total: 0,
    completed: 0,
    in_progress: 0,
    delayed: 0,
  };
  const msCompletionPct =
    msSummary.total > 0 ? Math.round((msSummary.completed / msSummary.total) * 100) : 0;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Projects Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Live portfolio metrics, milestones, and upcoming deadlines for{' '}
            <span className="font-medium text-slate-700">
              {activeOrganization?.name || 'your organization'}
            </span>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/projects/directory"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            All Projects
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            to="/projects/create"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            Create Project
          </Link>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {error}
        </div>
      )}

      <ProjectStats stats={stats} loading={loading} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Project Status Distribution
              </h2>
              <p className="text-xs text-slate-500">
                Active portfolio breakdown across lifecycle states
              </p>
            </div>
          </div>

          <div className="mt-4 h-64">
            {loading ? (
              <div className="h-full animate-pulse rounded-lg bg-slate-100" />
            ) : statusData.length === 0 ? (
              <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-500">
                No project data available yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    dataKey="count"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={88}
                    paddingAngle={2}
                  >
                    {statusData.map((entry) => (
                      <Cell
                        key={entry.status}
                        fill={PROJECT_STATUS_CHART_COLORS[entry.status] || '#64748B'}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val) => [`${val} ${val === 1 ? 'project' : 'projects'}`, 'Count']}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs text-slate-600">
            {(stats?.status_distribution || []).map((entry) => (
              <span key={entry.status} className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{
                    backgroundColor: PROJECT_STATUS_CHART_COLORS[entry.status] || '#64748B',
                  }}
                  aria-hidden="true"
                />
                <span>{entry.label}</span>
                <span className="font-semibold text-slate-900 tabular-nums">{entry.count}</span>
              </span>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Portfolio by Priority</h2>
            <p className="text-xs text-slate-500">
              Non-archived projects grouped by execution priority
            </p>
          </div>

          <div className="mt-4 h-64">
            {loading ? (
              <div className="h-full animate-pulse rounded-lg bg-slate-100" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={priorityData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: '#F1F5F9' }}
                    formatter={(val) => [`${val} ${val === 1 ? 'project' : 'projects'}`, 'Count']}
                  />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={48}>
                    {priorityData.map((entry) => (
                      <Cell
                        key={entry.priority}
                        fill={PROJECT_PRIORITY_CHART_COLORS[entry.priority] || '#3B82F6'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-blue-600" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">Portfolio Progress</h2>
          </div>
          <span className="text-xs font-medium text-slate-500">
            Task-based progress connects in Phase 7
          </span>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-4">
          <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-4">
            <p className="text-xs text-slate-500">Total Milestones</p>
            <p className="mt-1 text-xl font-semibold text-slate-900 tabular-nums">
              {msSummary.total}
            </p>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-4">
            <p className="text-xs text-slate-500">Completed Milestones</p>
            <p className="mt-1 text-xl font-semibold text-emerald-700 tabular-nums">
              {msSummary.completed}
            </p>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-4">
            <p className="text-xs text-slate-500">In Progress</p>
            <p className="mt-1 text-xl font-semibold text-blue-700 tabular-nums">
              {msSummary.in_progress}
            </p>
          </div>
          <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-4">
            <p className="text-xs text-slate-500">Delayed</p>
            <p className="mt-1 text-xl font-semibold text-rose-600 tabular-nums">
              {msSummary.delayed}
            </p>
          </div>
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-600">Milestone Completion Rate</span>
            <span className="font-semibold text-slate-900 tabular-nums">{msCompletionPct}%</span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-blue-600 transition-[width] duration-200"
              style={{ width: `${msCompletionPct}%` }}
            />
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">Upcoming Deadlines</h2>
            </div>
            <Link
              to="/projects/timeline"
              className="text-xs font-medium text-blue-600 hover:underline"
            >
              Timeline
            </Link>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-12 animate-pulse rounded bg-slate-100" />
                ))}
              </div>
            ) : !stats?.upcoming_deadlines?.length ? (
              <p className="py-8 text-center text-xs text-slate-500">
                No project deadlines falling within the next 45 days.
              </p>
            ) : (
              stats.upcoming_deadlines.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <Link
                      to={`/projects/${item.id}`}
                      className="block truncate text-sm font-medium text-slate-900 hover:text-blue-600"
                    >
                      {item.name}
                    </Link>
                    <p className="mt-0.5 text-xs text-slate-500">
                      <span className="font-mono">{item.project_key}</span>
                      {item.team_name ? ` · ${item.team_name}` : ''}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xs font-medium text-slate-800 tabular-nums">
                      {formatShortDate(item.end_date)}
                    </p>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                        PROJECT_PRIORITY_TEXT[item.priority] || 'text-slate-500'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          PROJECT_PRIORITY_DOT[item.priority] || 'bg-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                      {item.priority_label}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="space-y-3 lg:col-span-7">
          <h2 className="text-base font-semibold text-slate-900">Recent Project Activities</h2>
          <ProjectActivityFeed
            activities={stats?.recent_activities || []}
            loading={loading}
            showProjectKey
          />
        </section>
      </div>
    </div>
  );
}
