import SearchFilters from './SearchFilters.jsx';

export default function TaskAdvancedFilters({
  filters,
  onChange,
  onRemove,
  onClear,
  onApply,
  projects = [],
  teams = [],
  employees = [],
  tags = [],
}) {
  const set = (key, value) => onChange({ ...filters, [key]: value });

  return (
    <SearchFilters
      title="Advanced Task Filters"
      filters={filters}
      onRemoveFilter={onRemove}
      onClearAll={onClear}
      onApply={onApply}
    >
      <label className="block text-xs">
        <span className="mb-1 block font-medium text-slate-600">Project</span>
        <select
          value={filters.project || ''}
          onChange={(e) => set('project', e.target.value)}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
        >
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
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
        <span className="mb-1 block font-medium text-slate-600">Assignee</span>
        <select
          value={filters.assignee || ''}
          onChange={(e) => set('assignee', e.target.value)}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
        >
          <option value="">Any assignee</option>
          {employees.map((m) => (
            <option key={m.id} value={m.id}>{m.full_name}</option>
          ))}
        </select>
      </label>

      <label className="block text-xs">
        <span className="mb-1 block font-medium text-slate-600">Creator</span>
        <select
          value={filters.creator || ''}
          onChange={(e) => set('creator', e.target.value)}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
        >
          <option value="">Any creator</option>
          {employees.map((m) => (
            <option key={m.id} value={m.id}>{m.full_name}</option>
          ))}
        </select>
      </label>

      <label className="block text-xs">
        <span className="mb-1 block font-medium text-slate-600">Status</span>
        <select
          value={filters.status || ''}
          onChange={(e) => set('status', e.target.value)}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
        >
          <option value="">All statuses</option>
          <option value="backlog">Backlog</option>
          <option value="todo">Todo</option>
          <option value="in_progress">In Progress</option>
          <option value="in_review">In Review</option>
          <option value="done">Done</option>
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
        <span className="mb-1 block font-medium text-slate-600">Due date from</span>
        <input
          type="date"
          value={filters.due_from || ''}
          onChange={(e) => set('due_from', e.target.value)}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
        />
      </label>

      <label className="block text-xs">
        <span className="mb-1 block font-medium text-slate-600">Due date to</span>
        <input
          type="date"
          value={filters.due_to || ''}
          onChange={(e) => set('due_to', e.target.value)}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
        />
      </label>

      <label className="block text-xs">
        <span className="mb-1 block font-medium text-slate-600">Created from</span>
        <input
          type="date"
          value={filters.created_from || ''}
          onChange={(e) => set('created_from', e.target.value)}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
        />
      </label>

      <label className="block text-xs">
        <span className="mb-1 block font-medium text-slate-600">Tag</span>
        <input
          type="text"
          list="search-task-tags"
          value={filters.tags || ''}
          onChange={(e) => set('tags', e.target.value)}
          placeholder="e.g. backend, urgent"
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
        />
        <datalist id="search-task-tags">
          {tags.map((tg) => (
            <option key={tg.id || tg.name} value={tg.name || tg} />
          ))}
        </datalist>
      </label>

      <div className="flex flex-wrap items-center gap-4 pt-4 sm:col-span-2">
        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(filters.overdue)}
            onChange={(e) => set('overdue', e.target.checked ? 'true' : '')}
            className="h-4 w-4 rounded border-slate-300 text-blue-600"
          />
          <span>Overdue only</span>
        </label>
        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(filters.completed)}
            onChange={(e) => set('completed', e.target.checked ? 'true' : '')}
            className="h-4 w-4 rounded border-slate-300 text-blue-600"
          />
          <span>Completed only</span>
        </label>
        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(filters.unassigned)}
            onChange={(e) => set('unassigned', e.target.checked ? 'true' : '')}
            className="h-4 w-4 rounded border-slate-300 text-blue-600"
          />
          <span>Unassigned only</span>
        </label>
      </div>
    </SearchFilters>
  );
}
