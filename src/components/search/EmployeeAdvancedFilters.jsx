import SearchFilters from './SearchFilters.jsx';

export default function EmployeeAdvancedFilters({
  mode = 'employees',
  filters,
  onChange,
  onRemove,
  onClear,
  onApply,
  teams = [],
  employees = [],
}) {
  const set = (key, value) => onChange({ ...filters, [key]: value });

  if (mode === 'teams') {
    return (
      <SearchFilters
        title="Advanced Team Filters"
        filters={filters}
        onRemoveFilter={onRemove}
        onClearAll={onClear}
        onApply={onApply}
      >
        <label className="block text-xs">
          <span className="mb-1 block font-medium text-slate-600">Department</span>
          <input
            type="text"
            value={filters.department || ''}
            onChange={(e) => set('department', e.target.value)}
            placeholder="e.g. Engineering"
            className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
          />
        </label>
        <label className="block text-xs">
          <span className="mb-1 block font-medium text-slate-600">Team Leader</span>
          <select
            value={filters.leader || ''}
            onChange={(e) => set('leader', e.target.value)}
            className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
          >
            <option value="">Any leader</option>
            {employees.map((m) => (
              <option key={m.id} value={m.id}>{m.full_name}</option>
            ))}
          </select>
        </label>
        <label className="block text-xs">
          <span className="mb-1 block font-medium text-slate-600">Min members</span>
          <input
            type="number"
            min="0"
            value={filters.min_size || ''}
            onChange={(e) => set('min_size', e.target.value)}
            className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
          />
        </label>
        <label className="block text-xs">
          <span className="mb-1 block font-medium text-slate-600">Status</span>
          <select
            value={filters.status || ''}
            onChange={(e) => set('status', e.target.value)}
            className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </label>
      </SearchFilters>
    );
  }

  return (
    <SearchFilters
      title="Advanced Employee Filters"
      filters={filters}
      onRemoveFilter={onRemove}
      onClearAll={onClear}
      onApply={onApply}
    >
      <label className="block text-xs">
        <span className="mb-1 block font-medium text-slate-600">Department</span>
        <input
          type="text"
          value={filters.department || ''}
          onChange={(e) => set('department', e.target.value)}
          placeholder="e.g. Product"
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
        />
      </label>
      <label className="block text-xs">
        <span className="mb-1 block font-medium text-slate-600">Job Title</span>
        <input
          type="text"
          value={filters.job_title || ''}
          onChange={(e) => set('job_title', e.target.value)}
          placeholder="e.g. Engineer"
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
        />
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
        <span className="mb-1 block font-medium text-slate-600">Role</span>
        <select
          value={filters.role || ''}
          onChange={(e) => set('role', e.target.value)}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
        >
          <option value="">All roles</option>
          <option value="organization_admin">Admin</option>
          <option value="project_manager">Project Manager</option>
          <option value="team_lead">Team Lead</option>
          <option value="employee">Employee</option>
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
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
          <option value="invited">Invited</option>
        </select>
      </label>
      <label className="block text-xs">
        <span className="mb-1 block font-medium text-slate-600">Joined from</span>
        <input
          type="date"
          value={filters.joined_from || ''}
          onChange={(e) => set('joined_from', e.target.value)}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
        />
      </label>
      <label className="block text-xs">
        <span className="mb-1 block font-medium text-slate-600">Joined to</span>
        <input
          type="date"
          value={filters.joined_to || ''}
          onChange={(e) => set('joined_to', e.target.value)}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900"
        />
      </label>
    </SearchFilters>
  );
}
