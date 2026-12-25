import { Link } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { EVENT_STATUS_OPTIONS, EVENT_TYPE_OPTIONS } from '../../utils/calendarHelpers.js';

const SCOPE_TABS = [
  { id: 'all', label: 'All Calendars', to: '/calendar' },
  { id: 'my', label: 'My Calendar', to: '/calendar/my-calendar' },
  { id: 'team', label: 'Team', to: '/calendar/team' },
  { id: 'project', label: 'Projects', to: '/calendar/projects' },
  { id: 'organization', label: 'Organization', to: '/calendar/organization' },
];

export default function CalendarFilters({
  scope = 'all',
  filters,
  onChange,
  onReset,
  teams = [],
  projects = [],
}) {
  const hasActiveFilters = Boolean(
    filters.search || filters.type || filters.status || filters.team_id || filters.project_id
  );

  return (
    <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/70 px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {SCOPE_TABS.map((tab) => {
            const active = scope === tab.id;
            return (
              <Link
                key={tab.id}
                to={tab.to}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900 border border-transparent hover:border-slate-200'
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>

        <Link
          to="/meetings"
          className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
        >
          Manage Meetings →
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={filters.search}
            onChange={(e) => onChange({ search: e.target.value })}
            placeholder="Search events..."
            className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
          />
        </div>

        <select
          value={filters.type}
          onChange={(e) => onChange({ type: e.target.value })}
          aria-label="Filter by event type"
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-slate-400 focus:outline-none"
        >
          <option value="">All types</option>
          {EVENT_TYPE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <select
          value={filters.status}
          onChange={(e) => onChange({ status: e.target.value })}
          aria-label="Filter by event status"
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-slate-400 focus:outline-none"
        >
          <option value="">All statuses</option>
          {EVENT_STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <select
          value={filters.team_id}
          onChange={(e) => onChange({ team_id: e.target.value })}
          aria-label="Filter by team"
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-slate-400 focus:outline-none"
        >
          <option value="">All teams</option>
          {teams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-2">
          <select
            value={filters.project_id}
            onChange={(e) => onChange({ project_id: e.target.value })}
            aria-label="Filter by project"
            className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-slate-400 focus:outline-none"
          >
            <option value="">All projects</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onReset}
              title="Clear filters"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
