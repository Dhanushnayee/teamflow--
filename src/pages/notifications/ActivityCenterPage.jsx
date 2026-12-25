import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { useNotifications } from '../../context/NotificationContext.jsx';
import {
  extractApiErrorMessage,
  listOrganizationEmployees,
} from '../../services/organizationService.js';
import { listProjects } from '../../services/projectService.js';
import { listTeams } from '../../services/teamService.js';
import { listActivityFeed } from '../../services/notificationService.js';
import { NOTIFICATION_CATEGORIES } from '../../utils/notificationHelpers.js';
import ActivityFeed from '../../components/notifications/ActivityFeed.jsx';

const PAGE_SIZE = 20;

export default function ActivityCenterPage() {
  const { activeOrgId } = useOrganization();
  const { actorId } = useNotifications();

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [employees, setEmployees] = useState([]);
  const [projects, setProjects] = useState([]);
  const [teams, setTeams] = useState([]);

  const [filters, setFilters] = useState({
    category: '',
    user_id: '',
    project_id: '',
    team_id: '',
    start: '',
    end: '',
  });
  const [page, setPage] = useState(0);

  useEffect(() => {
    if (!activeOrgId) return undefined;
    let active = true;
    Promise.all([
      listOrganizationEmployees(activeOrgId, { page_size: 50 }).catch(() => ({ results: [] })),
      listProjects({ organization: activeOrgId, page_size: 50 }).catch(() => ({ results: [] })),
      listTeams({ organization: activeOrgId, page_size: 50 }).catch(() => ({ results: [] })),
    ]).then(([empRes, projRes, teamRes]) => {
      if (!active) return;
      setEmployees(Array.isArray(empRes?.results) ? empRes.results : []);
      setProjects(Array.isArray(projRes?.results) ? projRes.results : []);
      setTeams(Array.isArray(teamRes?.results) ? teamRes.results : []);
    });
    return () => {
      active = false;
    };
  }, [activeOrgId]);

  const fetchFeed = useCallback(async () => {
    if (!activeOrgId) return;
    setLoading(true);
    setError('');
    try {
      const data = await listActivityFeed(
        {
          organization: activeOrgId,
          category: filters.category || undefined,
          user_id: filters.user_id || undefined,
          project_id: filters.project_id || undefined,
          team_id: filters.team_id || undefined,
          start: filters.start || undefined,
          end: filters.end || undefined,
          page_size: PAGE_SIZE,
          offset: page * PAGE_SIZE,
        },
        actorId
      );
      setItems(Array.isArray(data?.results) ? data.results : []);
      setTotal(Number(data?.count) || 0);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to load activity feed.'));
    } finally {
      setLoading(false);
    }
  }, [activeOrgId, actorId, filters, page]);

  useEffect(() => {
    fetchFeed();
  }, [fetchFeed]);

  const updateFilter = (patch) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(0);
  };

  const hasFilters = Object.values(filters).some(Boolean);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="mx-auto max-w-[1100px] space-y-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Activity Center
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Unified timeline aggregating existing organization, team, project, task, and meeting activity.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-3 sm:px-5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-6">
            <select
              value={filters.category}
              onChange={(e) => updateFilter({ category: e.target.value })}
              aria-label="Filter activity by category"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="">All categories</option>
              {NOTIFICATION_CATEGORIES.filter((c) => c.value !== 'SYSTEM' && c.value !== 'CHAT').map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>

            <select
              value={filters.user_id}
              onChange={(e) => updateFilter({ user_id: e.target.value })}
              aria-label="Filter activity by actor"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="">All actors</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name || emp.name || emp.email}
                </option>
              ))}
            </select>

            <select
              value={filters.project_id}
              onChange={(e) => updateFilter({ project_id: e.target.value })}
              aria-label="Filter activity by project"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="">All projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <select
              value={filters.team_id}
              onChange={(e) => updateFilter({ team_id: e.target.value })}
              aria-label="Filter activity by team"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            >
              <option value="">All teams</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={filters.start}
              onChange={(e) => updateFilter({ start: e.target.value })}
              aria-label="Activity start date"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
            />

            <div className="flex items-center gap-2">
              <input
                type="date"
                value={filters.end}
                onChange={(e) => updateFilter({ end: e.target.value })}
                aria-label="Activity end date"
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
              />
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setFilters({
                      category: '',
                      user_id: '',
                      project_id: '',
                      team_id: '',
                      start: '',
                      end: '',
                    });
                    setPage(0);
                  }}
                  title="Clear filters"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        <ActivityFeed items={items} loading={loading} />

        {total > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/60 px-5 py-3 text-xs text-slate-600">
            <span className="tabular-nums">
              Page {page + 1} of {totalPages} · {total} activities
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <button
                type="button"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 disabled:opacity-40 cursor-pointer"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
