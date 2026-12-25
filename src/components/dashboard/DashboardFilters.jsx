import { Calendar, Filter, RotateCcw } from 'lucide-react';
import {
  DATE_RANGE_OPTIONS,
  TASK_STATUS_OPTIONS,
} from '../../data/dashboardData.js';

export default function DashboardFilters({
  filters,
  projects,
  onChangeFilter,
  onResetFilters,
}) {
  const isFiltered =
    filters.dateRange !== '30d' ||
    filters.projectId !== 'all' ||
    filters.status !== 'all';

  return (
    <section
      aria-label="Dashboard filters"
      className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
          <Filter className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Filters</span>
        </div>

        <div className="relative">
          <label htmlFor="filter-date-range" className="sr-only">
            Date range
          </label>
          <Calendar
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <select
            id="filter-date-range"
            value={filters.dateRange}
            onChange={(event) => onChangeFilter('dateRange', event.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 py-1.5 text-xs font-medium text-slate-800 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
          >
            {DATE_RANGE_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-project" className="sr-only">
            Project
          </label>
          <select
            id="filter-project"
            value={filters.projectId}
            onChange={(event) => onChangeFilter('projectId', event.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
          >
            <option value="all">All projects</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="filter-status" className="sr-only">
            Task status
          </label>
          <select
            id="filter-status"
            value={filters.status}
            onChange={(event) => onChangeFilter('status', event.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:border-slate-300 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
          >
            {TASK_STATUS_OPTIONS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 sm:justify-end">
        <span className="text-xs text-slate-500">
          Sample workspace metrics · API-ready
        </span>

        {isFiltered ? (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        ) : null}
      </div>
    </section>
  );
}
