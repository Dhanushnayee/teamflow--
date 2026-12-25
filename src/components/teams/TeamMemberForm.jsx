import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { TEAM_MEMBER_ROLE_OPTIONS } from '../../utils/teamHelpers.js';

export default function TeamMemberForm({
  open,
  mode = 'add', // 'add' | 'transfer'
  member = null,
  teams = [],
  employees = [],
  existingMemberIds = [],
  submitting = false,
  serverError = '',
  onSubmit,
  onCancel,
}) {
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState('');
  const [role, setRole] = useState('member');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (mode === 'transfer' && member) {
      const candidates = teams.filter((t) => t.id !== member.team);
      setSelectedTeamId(candidates[0] ? String(candidates[0].id) : '');
      setRole(member.role || 'member');
    } else {
      const available = employees.filter(
        (emp) => !existingMemberIds.includes(emp.id)
      );
      setSelectedEmployeeId(available[0] ? String(available[0].id) : '');
      setRole('member');
      setSelectedTeamId(teams[0] ? String(teams[0].id) : '');
    }
  }, [open, mode, member, teams, employees, existingMemberIds]);

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !submitting) onCancel?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, submitting, onCancel]);

  if (!open) return null;

  const availableEmployees = employees.filter(
    (emp) => !existingMemberIds.includes(emp.id)
  );
  const transferTargets = member
    ? teams.filter((t) => t.id !== member.team)
    : [];

  const handleSubmit = (event) => {
    event.preventDefault();
    setError('');
    if (mode === 'transfer') {
      if (!selectedTeamId) {
        setError('Select a destination team.');
        return;
      }
      onSubmit?.({
        target_team: Number(selectedTeamId),
        role,
      });
      return;
    }

    if (!selectedEmployeeId) {
      setError('Select an employee to add.');
      return;
    }
    onSubmit?.({
      team_id: selectedTeamId ? Number(selectedTeamId) : undefined,
      organization_membership: Number(selectedEmployeeId),
      role,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onCancel?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="team-member-form-title"
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="team-member-form-title" className="text-base font-semibold text-slate-900">
              {mode === 'transfer' ? 'Transfer Team Member' : 'Add Team Member'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {mode === 'transfer'
                ? `Move ${member?.employee?.full_name || 'member'} to another team in this organization.`
                : 'Assign an existing employee from this organization.'}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            aria-label="Close modal"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5" noValidate>
          {serverError || error ? (
            <div
              role="alert"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              {serverError || error}
            </div>
          ) : null}

          {mode === 'transfer' ? (
            <div>
              <label htmlFor="tm-target-team" className="block text-sm font-medium text-slate-700">
                Destination Team
              </label>
              <select
                id="tm-target-team"
                value={selectedTeamId}
                onChange={(event) => setSelectedTeamId(event.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                {transferTargets.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name} ({team.department})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <>
              {teams.length > 0 ? (
                <div>
                  <label htmlFor="tm-team" className="block text-sm font-medium text-slate-700">
                    Team
                  </label>
                  <select
                    id="tm-team"
                    value={selectedTeamId}
                    onChange={(event) => setSelectedTeamId(event.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    {teams.map((team) => (
                      <option key={team.id} value={team.id}>
                        {team.name} ({team.department})
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <div>
                <label htmlFor="tm-employee" className="block text-sm font-medium text-slate-700">
                  Employee
                </label>
                {availableEmployees.length === 0 ? (
                  <p className="mt-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                    All organization employees are already assigned to this team.
                  </p>
                ) : (
                  <select
                    id="tm-employee"
                    value={selectedEmployeeId}
                    onChange={(event) => setSelectedEmployeeId(event.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    {availableEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.full_name} ({emp.employee_id}) — {emp.department}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </>
          )}

          <div>
            <label htmlFor="tm-role" className="block text-sm font-medium text-slate-700">
              Team Role
            </label>
            <select
              id="tm-role"
              value={role}
              onChange={(event) => setRole(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              {TEAM_MEMBER_ROLE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onCancel}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                submitting ||
                (mode === 'add' && availableEmployees.length === 0) ||
                (mode === 'transfer' && transferTargets.length === 0)
              }
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting
                ? 'Saving...'
                : mode === 'transfer'
                  ? 'Transfer Member'
                  : 'Add Member'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
