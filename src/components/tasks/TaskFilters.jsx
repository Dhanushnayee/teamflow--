import { RotateCcw, Search } from 'lucide-react';
import {
  TASK_PRIORITY_OPTIONS,
  TASK_SORT_OPTIONS,
  TASK_STATUS_OPTIONS,
} from '../../utils/taskHelpers.js';

const DUE_DATE_OPTIONS = [
  { value: '', label: 'All Due Dates' },
  { value: 'today', label: 'Due Today' },
  { value: 'upcoming', label: 'Upcoming (14d)' },
  { value: 'overdue', label: 'Overdue' },
];

export default function TaskFilters({
  filters,
  projects = [],
  teams = [],
  employees = [],
  onChange,
  onReset,
  showStatus = true,
  showDueDate = true,
  showSort = true,
}) {
  const hasActiveFilters = Boolean(
    filters.search ||
      (filters.project && filters.project !== 'all') ||
      (filters.team && filters.team !== 'all') ||
      (filters.assignee && filters.assignee !== 'all') ||
      (showStatus && filters.status && filters.status !== 'all') ||
      (filters.priority && filters.priority !== 'all') ||
      (showDueDate && filters.due_date) ||
      (showSort && filters.sort && filters.sort !== '-updated_at')
  );

  const selectCls =
    'w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-700 transition-colors focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20';

  const hasRowTwo = showStatus || showDueDate || showSort;

  return (
    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
      <div
        className={`grid grid-cols-1 gap-2.5 sm:grid-cols-2 ${
          hasRowTwo ? 'lg:grid-cols-5' : 'lg:grid-cols-6'
        }`}
      >
        <div className="relative sm:col-span-2 lg:col-span-2">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={filters.search || ''}
            onChange={(e) => onChange({ search: e.target.value })}
            placeholder="Search tasks or keys..."
            aria-label="Search tasks"
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-800 placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>

        <select
          aria-label="Filter by project"
          value={filters.project || 'all'}
          onChange={(e) => onChange({ project: e.target.value })}
          className={selectCls}
        >
          <option value="all">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={String(p.id)}>
              {p.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by team"
          value={filters.team || 'all'}
          onChange={(e) => onChange({ team: e.target.value })}
          className={selectCls}
        >
          <option value="all">All Teams</option>
          {teams.map((t) => (
            <option key={t.id} value={String(t.id)}>
              {t.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by assignee"
          value={filters.assignee || 'all'}
          onChange={(e) => onChange({ assignee: e.target.value })}
          className={selectCls}
        >
          <option value="all">All Assignees</option>
          {employees.map((emp) => (
            <option key={emp.id} value={String(emp.id)}>
              {emp.full_name}
            </option>
          ))}
        </select>

        {!hasRowTwo && (
          <select
            aria-label="Filter by priority"
            value={filters.priority || 'all'}
            onChange={(e) => onChange({ priority: e.target.value })}
            className={selectCls}
          >
            <option value="all">All Priorities</option>
            {TASK_PRIORITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )}
      </div>

      {hasRowTwo && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {showStatus && (
            <select
              aria-label="Filter by status"
              value={filters.status || 'all'}
              onChange={(e) => onChange({ status: e.target.value })}
              className={selectCls}
            >
              <option value="all">All Statuses</option>
              {TASK_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Filter by priority"
            value={filters.priority || 'all'}
            onChange={(e) => onChange({ priority: e.target.value })}
            className={selectCls}
          >
            <option value="all">All Priorities</option>
            {TASK_PRIORITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          {showDueDate && (
            <select
              aria-label="Filter by due date"
              value={filters.due_date || ''}
              onChange={(e) => onChange({ due_date: e.target.value })}
              className={selectCls}
            >
              {DUE_DATE_OPTIONS.map((opt) => (
                <option key={opt.value || 'all'} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}

          {showSort && (
            <select
              aria-label="Sort tasks"
              value={filters.sort || '-updated_at'}
              onChange={(e) => onChange({ sort: e.target.value })}
              className={selectCls}
            >
              {TASK_SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {hasActiveFilters && (
        <div className="flex justify-end border-t border-slate-100 pt-2.5">
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset filters
          </button>
        </div>
      )}
    </div>
  );
}
