import SearchFilters from './SearchFilters.jsx';

export default function ProjectAdvancedFilters({
  filters,
  onChange,
  onRemove,
  onClear,
  onApply,
  teams = [],
  employees = [],
}) {
  const set = (key, value) => onChange({ ...filters, [key]: value });

  return (
    <SearchFilters
      title="Advanced Project Filters"
      filters={filters}
      onRemoveFilter={onRemove}
      onClearAll={onClear}
      onApply={onApply}
    >
      <label className="block text-xs">
        <span className="mb-1 block font-medium text-slate-600">Status</span>
        <select
          value={filters.status || ''}
          onChange={(e) => set('status', e.target.value)}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
        >
          <option value="">All statuses</option>
          <option value="planning">Planning</option>
          <option value="active">Active</option>
          <option value="on_hold">On Hold</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </label>

      <label className="block text-xs">
        <span className="mb-1 block font-medium text-slate-600">Priority</span>
        <select
          value={filters.priority || ''}
          onChange={(e) => set('priority', e.target.value)}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
        >
          <option value="">All priorities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
      </label>

      <label className="block text-xs">
        <span className="mb-1 block font-medium text-slate-600">Project Manager</span>
        <select
          value={filters.manager || ''}
          onChange={(e) => set('manager', e.target.value)}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
        >
          <option value="">Any manager</option>
          {employees.map((m) => (
            <option key={m.id} value={m.id}>{m.full_name}</option>
          ))}
        </select>
      </label>

      <label className="block text-xs">
        <span className="mb-1 block font-medium text-slate-600">Team</span>
        <select
          value={filters.team || ''}
          onChange={(e) => set('team', e.target.value)}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
        >
          <option value="">All teams</option>
          {teams.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      </label>

      <label className="block text-xs">
        <span className="mb-1 block font-medium text-slate-600">Start date (from)</span>
        <input
          type="date"
          value={filters.start_date || ''}
          onChange={(e) => set('start_date', e.target.value)}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
        />
      </label>

      <label className="block text-xs">
        <span className="mb-1 block font-medium text-slate-600">Deadline (to)</span>
        <input
          type="date"
          value={filters.end_date || ''}
          onChange={(e) => set('end_date', e.target.value)}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
        />
      </label>

      <label className="block text-xs">
        <span className="mb-1 block font-medium text-slate-600">Min progress (%)</span>
        <input
          type="number"
          min="0"
          max="100"
          value={filters.min_progress || ''}
          onChange={(e) => set('min_progress', e.target.value)}
          placeholder="0"
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
        />
      </label>

      <label className="block text-xs">
        <span className="mb-1 block font-medium text-slate-600">Sort by</span>
        <select
          value={filters.sort_by || 'relevance'}
          onChange={(e) => set('sort_by', e.target.value)}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
        >
          <option value="relevance">Recent</option>
          <option value="name">Project name</option>
          <option value="created_at">Created date</option>
          <option value="deadline">Deadline</option>
          <option value="priority">Priority</option>
          <option value="progress">Progress %</option>
        </select>
      </label>

      <div className="flex flex-wrap items-center gap-4 pt-2 sm:col-span-4">
        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(filters.active_only)}
            onChange={(e) => set('active_only', e.target.checked ? 'true' : '')}
            className="h-4 w-4 rounded border-slate-300 text-blue-600"
          />
          <span>Active projects</span>
        </label>
        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(filters.completed_only)}
            onChange={(e) => set('completed_only', e.target.checked ? 'true' : '')}
            className="h-4 w-4 rounded border-slate-300 text-blue-600"
          />
          <span>Completed projects</span>
        </label>
        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(filters.delayed_only)}
            onChange={(e) => set('delayed_only', e.target.checked ? 'true' : '')}
            className="h-4 w-4 rounded border-slate-300 text-blue-600"
          />
          <span>Delayed projects</span>
        </label>
      </div>
    </SearchFilters>
  );
}
