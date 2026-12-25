import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CalendarClock,
  Columns3,
  List,
  Plus,
  RefreshCw,
} from 'lucide-react';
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
import TaskStats from '../../components/tasks/TaskStats.jsx';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import { getTasksStatistics } from '../../services/taskService.js';
import { formatRelativeTimestamp, getInitials } from '../../utils/organizationHelpers.js';
import { formatShortDate } from '../../utils/projectHelpers.js';
import {
  DEMO_ACTOR_ID,
  TASK_PRIORITY_CHART_COLORS,
  TASK_PRIORITY_DOT,
  TASK_STATUS_CHART_COLORS,
  TASK_STATUS_DOT,
  TASK_STATUS_TEXT,
} from '../../utils/taskHelpers.js';

export default function TasksOverview() {
  const { activeOrgId } = useOrganization();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStats = useCallback(
    async (signal) => {
      if (!activeOrgId) return;
      setLoading(true);
      setError('');
      try {
        const data = await getTasksStatistics(
          { organization: activeOrgId, assignee: DEMO_ACTOR_ID },
          signal
        );
        if (signal?.aborted) return;
        setStats(data);
      } catch (err) {
        if (!signal?.aborted) {
          setError(extractApiErrorMessage(err, 'Failed to load task analytics.'));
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

  const statusData = (stats?.status_distribution || []).map((row) => ({
    ...row,
    color: TASK_STATUS_CHART_COLORS[row.status] || '#64748B',
  }));
  const nonZeroStatusData = statusData.filter((d) => d.count > 0);
  const priorityData = (stats?.priority_distribution || []).map((row) => ({
    ...row,
    color: TASK_PRIORITY_CHART_COLORS[row.priority] || '#64748B',
  }));

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Tasks Overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Live task status, priority balance, upcoming deadlines, and recent updates.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/tasks/board"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Columns3 className="h-4 w-4 text-slate-500" aria-hidden="true" />
            Kanban Board
          </Link>
          <Link
            to="/tasks"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <List className="h-4 w-4 text-slate-500" aria-hidden="true" />
            All Tasks
          </Link>
          <Link
            to="/tasks/create"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Task
          </Link>
        </div>
      </header>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => loadStats()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      <TaskStats stats={stats} loading={loading} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Task Status Distribution
              </h2>
              <p className="text-xs text-slate-500">Breakdown across Kanban columns</p>
            </div>
          </div>
          {loading ? (
            <div className="h-64 animate-pulse rounded-lg bg-slate-100" />
          ) : nonZeroStatusData.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-500">
              No tasks yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-5">
              <div className="h-60 sm:col-span-3">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={nonZeroStatusData}
                      dataKey="count"
                      nameKey="label"
                      innerRadius={56}
                      outerRadius={88}
                      paddingAngle={2}
                    >
                      {nonZeroStatusData.map((entry) => (
                        <Cell key={entry.status} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: '8px',
                        border: '1px solid #E2E8F0',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-2 sm:col-span-2">
                {statusData.map((item) => (
                  <li
                    key={item.status}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="inline-flex items-center gap-2 text-slate-600">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: item.color }}
                        aria-hidden="true"
                      />
                      {item.label}
                    </span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {item.count}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Priority Distribution
            </h2>
            <p className="text-xs text-slate-500">Task volume by urgency level</p>
          </div>
          {loading ? (
            <div className="h-64 animate-pulse rounded-lg bg-slate-100" />
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={priorityData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: '#64748B' }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 12, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#F8FAFC' }}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="Tasks" radius={[6, 6, 0, 0]} maxBarSize={52}>
                    {priorityData.map((entry) => (
                      <Cell key={entry.priority} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-blue-600" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">
                Upcoming Deadlines
              </h2>
            </div>
            <Link
              to="/tasks?due_date=upcoming"
              className="text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              View all
            </Link>
          </div>
          {loading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
              ))}
            </div>
          ) : (stats?.upcoming_deadlines || []).length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center text-xs text-slate-500">
              No active tasks due in the next 21 days.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {stats.upcoming_deadlines.map((task) => (
                <li
                  key={task.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-medium text-slate-500">
                        {task.task_key}
                      </span>
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          TASK_PRIORITY_DOT[task.priority] || 'bg-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                    </div>
                    <Link
                      to={`/tasks/${task.id}`}
                      className="mt-0.5 block truncate text-sm font-medium text-slate-900 hover:text-blue-700"
                    >
                      {task.title}
                    </Link>
                    <p className="text-xs text-slate-500">{task.project_name}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xs font-semibold text-slate-700 tabular-nums">
                      {formatShortDate(task.due_date)}
                    </p>
                    <p
                      className={`mt-0.5 text-[11px] font-medium ${
                        TASK_STATUS_TEXT[task.status] || 'text-slate-500'
                      }`}
                    >
                      {task.status_label}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              Recently Updated Tasks
            </h2>
            <Link
              to="/tasks"
              className="text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              View directory
            </Link>
          </div>
          {loading ? (
            <div className="space-y-2.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
              ))}
            </div>
          ) : (stats?.recently_updated || []).length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center text-xs text-slate-500">
              No tasks found in this organization.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {stats.recently_updated.map((task) => (
                <li
                  key={task.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold text-slate-700">
                      {task.assignee_details
                        ? getInitials(task.assignee_details.full_name)
                        : '—'}
                    </span>
                    <div className="min-w-0">
                      <Link
                        to={`/tasks/${task.id}`}
                        className="block truncate text-sm font-medium text-slate-900 hover:text-blue-700"
                      >
                        {task.title}
                      </Link>
                      <p className="truncate text-xs text-slate-500">
                        <span className="font-mono text-[11px]">{task.task_key}</span> ·{' '}
                        {task.project_name}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                        TASK_STATUS_TEXT[task.status] || 'text-slate-600'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          TASK_STATUS_DOT[task.status] || 'bg-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                      {task.status_label}
                    </span>
                    <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                      {formatRelativeTimestamp(task.updated_at)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
