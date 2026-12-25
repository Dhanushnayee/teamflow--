import { RotateCcw, Search } from 'lucide-react';
import { ROLE_OPTIONS } from '../../utils/organizationHelpers.js';

const SORT_OPTIONS = [
  { value: '-joined_at', label: 'Newest Joined' },
  { value: 'joined_at', label: 'Oldest Joined' },
  { value: 'full_name', label: 'Name (A–Z)' },
  { value: '-full_name', label: 'Name (Z–A)' },
  { value: 'employee_id', label: 'Employee ID (Asc)' },
  { value: '-employee_id', label: 'Employee ID (Desc)' },
  { value: 'department', label: 'Department (A–Z)' },
  { value: 'role', label: 'Role (A–Z)' },
];

export default function EmployeeFilters({
  search,
  department,
  role,
  sort,
  departments = [],
  onSearchChange,
  onDepartmentChange,
  onRoleChange,
  onSortChange,
  onReset,
}) {
  const hasActiveFilters =
    Boolean(search.trim()) ||
    department !== 'all' ||
    role !== 'all' ||
    sort !== '-joined_at';

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="relative md:col-span-4">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search name, ID, email, or title..."
            aria-label="Search employees"
            className="w-full rounded-lg border border-slate-200 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>

        <div className="md:col-span-3">
          <select
            value={department}
            onChange={(event) => onDepartmentChange(event.target.value)}
            aria-label="Filter by department"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="all">All Departments</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-2">
          <select
            value={role}
            onChange={(event) => onRoleChange(event.target.value)}
            aria-label="Filter by role"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="all">All Roles</option>
            {ROLE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 md:col-span-3">
          <select
            value={sort}
            onChange={(event) => onSortChange(event.target.value)}
            aria-label="Sort employees"
            className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onReset}
            disabled={!hasActiveFilters}
            title="Reset filters"
            aria-label="Reset filters"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
