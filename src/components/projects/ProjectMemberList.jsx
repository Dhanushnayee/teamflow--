import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2, UserPlus, X } from 'lucide-react';
import { formatReadableDate, getInitials } from '../../utils/organizationHelpers.js';
import { PROJECT_MEMBER_ROLE_OPTIONS } from '../../utils/projectHelpers.js';

export default function ProjectMemberList({
  members = [],
  employees = [],
  loading = false,
  onAddMember,
  onRoleChange,
  onRemoveMember,
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [selectedRole, setSelectedRole] = useState('contributor');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const assignedIds = new Set(members.map((m) => m.organization_membership));
  const availableEmployees = employees.filter((emp) => !assignedIds.has(emp.id));

  const handleAdd = async (event) => {
    event.preventDefault();
    if (!selectedEmpId) {
      setFormError('Select an organization employee to assign.');
      return;
    }
    setSubmitting(true);
    setFormError('');
    try {
      await onAddMember?.({
        organization_membership: Number(selectedEmpId),
        role: selectedRole,
      });
      setSelectedEmpId('');
      setSelectedRole('contributor');
      setModalOpen(false);
    } catch (err) {
      setFormError(err?.message || 'Unable to assign member.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Assigned Project Members</h2>
          <p className="text-xs text-slate-500">
            Assign organization employees, update project roles, or remove access.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setFormError('');
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          Assign Member
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Member
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">
                  Employee ID
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">
                  Department
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">
                  Project Role
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">
                  Joined
                </th>
                <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-400">
                    Loading project members...
                  </td>
                </tr>
              ) : members.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                    No members assigned to this project yet.
                  </td>
                </tr>
              ) : (
                members.map((member) => {
                  const emp = member.employee;
                  return (
                    <tr key={member.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-[11px] font-bold text-white">
                            {getInitials(emp?.full_name || 'M')}
                          </span>
                          <div className="min-w-0">
                            <Link
                              to={`/organization/employees/${emp?.id || member.organization_membership}`}
                              className="block truncate font-medium text-slate-900 hover:text-blue-600"
                            >
                              {emp?.full_name || 'Unknown'}
                            </Link>
                            <span className="block truncate text-xs text-slate-500">
                              {emp?.job_title || emp?.email || ''}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600">
                        {emp?.employee_id || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                        {emp?.department || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <select
                          value={member.role}
                          onChange={(e) => onRoleChange?.(member, e.target.value)}
                          aria-label={`Role for ${emp?.full_name || 'member'}`}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                        >
                          {PROJECT_MEMBER_ROLE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500 tabular-nums">
                        {formatReadableDate(member.joined_at)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onRemoveMember?.(member)}
                          aria-label={`Remove ${emp?.full_name || 'member'}`}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !submitting) {
              setModalOpen(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="assign-member-title"
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 id="assign-member-title" className="text-base font-semibold text-slate-900">
                Assign Project Member
              </h3>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleAdd} className="mt-4 space-y-4">
              {formError && (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {formError}
                </p>
              )}

              <div>
                <label
                  htmlFor="assign-emp-select"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Organization Employee
                </label>
                <select
                  id="assign-emp-select"
                  value={selectedEmpId}
                  onChange={(e) => setSelectedEmpId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  <option value="">Select an employee...</option>
                  {availableEmployees.map((emp) => (
                    <option key={emp.id} value={String(emp.id)}>
                      {emp.full_name} ({emp.employee_id}) — {emp.department}
                    </option>
                  ))}
                </select>
                {availableEmployees.length === 0 && (
                  <p className="mt-1 text-xs text-slate-500">
                    All organization employees are already assigned to this project.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="assign-role-select"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Project Role
                </label>
                <select
                  id="assign-role-select"
                  value={selectedRole}
                  onChange={(e) => setSelectedRole(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                >
                  {PROJECT_MEMBER_ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || availableEmployees.length === 0}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? 'Assigning...' : 'Assign Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
