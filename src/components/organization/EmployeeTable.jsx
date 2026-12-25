import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Eye, Pencil, Trash2, Users } from 'lucide-react';
import {
  formatReadableDate,
  getInitials,
  ROLE_LABEL_MAP,
} from '../../utils/organizationHelpers.js';

const STATUS_DOT = {
  active: 'bg-emerald-500',
  on_leave: 'bg-amber-500',
  inactive: 'bg-slate-400',
};

const STATUS_TEXT = {
  active: 'text-emerald-700',
  on_leave: 'text-amber-700',
  inactive: 'text-slate-600',
};

export default function EmployeeTable({
  employees = [],
  loading = false,
  page = 1,
  pageSize = 8,
  totalCount = 0,
  totalPages = 1,
  onPageChange,
  onEdit,
  onDelete,
  onClearFilters,
}) {
  const startItem = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const endItem = Math.min(page * pageSize, totalCount);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Joined</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-sm">
            {loading ? (
              Array.from({ length: 5 }).map((_, idx) => (
                <tr key={idx}>
                  <td className="px-4 py-3.5" colSpan={7}>
                    <div className="h-5 w-full animate-pulse rounded bg-slate-100" />
                  </td>
                </tr>
              ))
            ) : employees.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-6 py-14 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                    <Users className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <p className="mt-3 text-sm font-semibold text-slate-900">
                    No matching employees found
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Try adjusting your search query or filters, or add a new employee.
                  </p>
                  {onClearFilters ? (
                    <button
                      type="button"
                      onClick={onClearFilters}
                      className="mt-4 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                    >
                      Clear filters
                    </button>
                  ) : null}
                </td>
              </tr>
            ) : (
              employees.map((employee) => {
                const roleLabel =
                  employee.role_label || ROLE_LABEL_MAP[employee.role] || employee.role;
                const statusLabel = employee.status_label || employee.status;
                return (
                  <tr
                    key={employee.id}
                    className="transition-colors hover:bg-slate-50/70"
                  >
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-xs font-semibold text-white">
                          {getInitials(employee.full_name)}
                        </span>
                        <div className="min-w-0">
                          <Link
                            to={`/organization/employees/${employee.id}`}
                            className="block truncate font-semibold text-slate-900 transition-colors hover:text-blue-600"
                          >
                            {employee.full_name}
                          </Link>
                          <p className="truncate text-xs text-slate-500">
                            {employee.job_title}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap font-mono text-xs text-slate-600">
                      {employee.employee_id}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-slate-700">{employee.department}</td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-slate-700">{roleLabel}</td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-xs text-slate-600 tabular-nums">
                      {formatReadableDate(employee.joined_at)}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                          STATUS_TEXT[employee.status] || 'text-slate-600'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            STATUS_DOT[employee.status] || 'bg-slate-400'
                          }`}
                          aria-hidden="true"
                        />
                        {statusLabel}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          to={`/organization/employees/${employee.id}`}
                          aria-label={`View ${employee.full_name}`}
                          title="View profile"
                          className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-blue-600"
                        >
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => onEdit?.(employee)}
                          aria-label={`Edit ${employee.full_name}`}
                          title="Edit employee"
                          className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete?.(employee)}
                          aria-label={`Remove ${employee.full_name}`}
                          title="Remove employee"
                          className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/50 px-4 py-3 sm:flex-row">
        <p className="text-xs text-slate-600 tabular-nums">
          {totalCount === 0
            ? 'Showing 0 employees'
            : `Showing ${startItem}–${endItem} of ${totalCount} employees`}
        </p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => onPageChange?.(page - 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Previous
          </button>
          <span className="px-2 text-xs font-medium text-slate-700 tabular-nums">
            Page {page} of {Math.max(1, totalPages)}
          </span>
          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => onPageChange?.(page + 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
