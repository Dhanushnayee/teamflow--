import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Search } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { useAnalyticsRefs } from '../../hooks/useAnalyticsRefs.js';
import { getActivityAnalytics } from '../../services/analyticsService.js';
import AnalyticsSubNav from '../../components/analytics/AnalyticsSubNav.jsx';
import AnalyticsCard from '../../components/analytics/AnalyticsCard.jsx';
import { formatRelativeTime } from '../../utils/notificationHelpers.js';

const CATEGORIES = ['ALL', 'TASK', 'PROJECT', 'TEAM', 'MEETING', 'CALENDAR', 'ORGANIZATION'];

export default function ActivityAnalytics() {
  const { activeOrgId } = useOrganization();
  const { employees } = useAnalyticsRefs(activeOrgId);
  const [category, setCategory] = useState('ALL');
  const [employee, setEmployee] = useState('all');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({ count: 0, results: [], categories: {} });

  useEffect(() => {
    if (!activeOrgId) return undefined;
    const controller = new AbortController();
    setLoading(true);
    getActivityAnalytics(
      {
        organization: activeOrgId,
        category: category !== 'ALL' ? category : undefined,
        employee: employee !== 'all' ? employee : undefined,
        search: search.trim() || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      },
      1,
      controller.signal
    )
      .then((res) => {
        if (!controller.signal.aborted) setData(res);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [activeOrgId, category, employee, search, startDate, endDate]);

  const inputCls =
    'h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none';

  return (
    <div className="space-y-6 pb-8">
      <header>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Activity Analytics
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Unified live activity records reused across projects, tasks, teams, and meetings.
        </p>
      </header>

      <AnalyticsSubNav />

      <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <AnalyticsCard label="Matching Events" value={data.count} icon={Activity} tone="blue" />
        <AnalyticsCard label="Task Events" value={data.categories?.TASK ?? 0} />
        <AnalyticsCard label="Project Events" value={data.categories?.PROJECT ?? 0} tone="indigo" />
        <AnalyticsCard label="Meeting Events" value={data.categories?.MEETING ?? 0} tone="emerald" />
      </section>

      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search descriptions or actors..."
            className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs focus:border-blue-500 focus:outline-none"
          />
        </div>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c === 'ALL' ? 'All Categories' : c}
            </option>
          ))}
        </select>
        <select value={employee} onChange={(e) => setEmployee(e.target.value)} className={inputCls}>
          <option value="all">All Employees</option>
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.full_name}
            </option>
          ))}
        </select>
        <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputCls} />
        <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputCls} />
      </div>

      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : data.results.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-slate-500">
            No activity records match the current filters.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.results.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-slate-900">
                    {item.action_url && item.action_url.startsWith('/') ? (
                      <Link to={item.action_url} className="text-blue-600 hover:underline">
                        {item.description}
                      </Link>
                    ) : (
                      item.description
                    )}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {item.category} · {item.actor_name} · {String(item.action || '').replace(/_/g, ' ')}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] text-slate-400 tabular-nums">
                  {formatRelativeTime(item.created_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
