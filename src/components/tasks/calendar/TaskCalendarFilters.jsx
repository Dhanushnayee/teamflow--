import { RotateCcw, Search } from 'lucide-react';
import {
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
} from '../../../utils/taskHelpers.js';

const QUICK_DUE_OPTIONS = [
  { value: '', label: 'All Tasks' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'upcoming', label: 'Upcoming (14d)' },
  { value: 'today', label: 'Due Today' },
  { value: 'completed', label: 'Completed' },
];

export default function TaskCalendarFilters({
  filters,
  filterOptions,
  scopeMeta,
  onChange,
  onReset,
}) {
  const teams = filterOptions?.teams || [];
  const projects = filterOptions?.projects || [];
  const assignees = filterOptions?.assignees || [];

  const hasActiveFilters = Boolean(
    filters.search ||
      filters.team !== 'all' ||
      filters.project !== 'all' ||
      filters.assignee !== 'all' ||
      filters.status !== 'all' ||
      filters.priority !== 'all' ||
      filters.quickFilter
  );

  return (
    <div className="space-y-3 border-b border-slate-200/80 bg-slate-50/70 px-4 py-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {QUICK_DUE_OPTIONS.map((opt) => {
          const active = filters.quickFilter === opt.value;
          return (
            <button
              key={opt.value || 'all'}
              type="button"
              onClick={() => onChange?.({ quickFilter: opt.value })}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? opt.value === 'overdue'
                    ? 'border-rose-300 bg-rose-50 text-rose-700'
                    : 'border-blue-300 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          );
        })}

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onReset}
            className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:text-slate-800 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="relative xl:col-span-2">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={filters.search}
            onChange={(e) => onChange?.({ search: e.target.value })}
            placeholder="Search title, ID, project, or assignee..."
            aria-label="Search calendar tasks"
            className="h-8 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
          />
        </div>

        {scopeMeta?.can_filter_team && (
          <select
            aria-label="Filter by team"
            value={filters.team}
            onChange={(e) => onChange?.({ team: e.target.value })}
            className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
          >
            <option value="all">
              {scopeMeta.role_tier === 'admin' ? 'All Teams' : 'My Teams'}
            </option>
            {teams.map((t) => (
              <option key={t.id} value={String(t.id)}>
                {t.name}
              </option>
            ))}
          </select>
        )}

        {scopeMeta?.can_filter_project && (
          <select
            aria-label="Filter by project"
            value={filters.project}
            onChange={(e) => onChange?.({ project: e.target.value })}
            className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
          >
            <option value="all">
              {scopeMeta.role_tier === 'admin' ? 'All Projects' : 'My Projects'}
            </option>
            {projects.map((p) => (
              <option key={p.id} value={String(p.id)}>
                {p.name}
              </option>
            ))}
          </select>
        )}

        {scopeMeta?.can_filter_assignee && (
          <select
            aria-label="Filter by employee"
            value={filters.assignee}
            onChange={(e) => onChange?.({ assignee: e.target.value })}
            className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
          >
            <option value="all">
              {scopeMeta.role_tier === 'admin' ? 'All Employees' : 'Team Members'}
            </option>
            {assignees.map((emp) => (
              <option key={emp.id} value={String(emp.id)}>
                {emp.full_name}
              </option>
            ))}
          </select>
        )}

        <select
          aria-label="Filter by status"
          value={filters.status}
          onChange={(e) => onChange?.({ status: e.target.value })}
          className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
        >
          <option value="all">All Statuses</option>
          {TASK_STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by priority"
          value={filters.priority}
          onChange={(e) => onChange?.({ priority: e.target.value })}
          className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
        >
          <option value="all">All Priorities</option>
          {TASK_PRIORITY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
