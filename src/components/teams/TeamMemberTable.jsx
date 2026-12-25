import { Link } from 'react-router-dom';
import { ArrowRightLeft, Crown, Eye, Trash2, Users } from 'lucide-react';
import { formatReadableDate, getInitials } from '../../utils/organizationHelpers.js';
import { TEAM_MEMBER_ROLE_OPTIONS } from '../../utils/teamHelpers.js';

export default function TeamMemberTable({
  members = [],
  loading = false,
  showTeamColumn = false,
  leaderMembershipId = null,
  availableTeams = [],
  onRoleChange,
  onSetLeader,
  onTransfer,
  onRemove,
}) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[780px] border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <th className="px-4 py-3">Member</th>
              <th className="px-4 py-3">ID</th>
              {showTeamColumn ? <th className="px-4 py-3">Team</th> : null}
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Team Role</th>
              <th className="px-4 py-3">Joined</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100 text-sm">
            {loading ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <tr key={idx}>
                  <td colSpan={showTeamColumn ? 7 : 6} className="px-4 py-3.5">
                    <div className="h-5 w-full animate-pulse rounded bg-slate-100" />
                  </td>
                </tr>
              ))
            ) : members.length === 0 ? (
              <tr>
                <td colSpan={showTeamColumn ? 7 : 6} className="px-6 py-12 text-center">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                    <Users className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <p className="mt-3 text-sm font-semibold text-slate-900">
                    No team members assigned
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Add employees from this organization to populate the team roster.
                  </p>
                </td>
              </tr>
            ) : (
              members.map((member) => {
                const emp = member.employee;
                if (!emp) return null;
                const isLeader =
                  (leaderMembershipId && Number(leaderMembershipId) === emp.id) ||
                  member.role === 'team_leader';

                const transferableTeams = availableTeams.filter(
                  (t) => t.id !== member.team
                );

                return (
                  <tr key={member.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-xs font-semibold text-white">
                          {getInitials(emp.full_name)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <Link
                              to={`/organization/employees/${emp.id}`}
                              className="truncate font-semibold text-slate-900 hover:text-blue-600"
                            >
                              {emp.full_name}
                            </Link>
                            {isLeader ? (
                              <Crown
                                className="h-3.5 w-3.5 shrink-0 text-amber-500"
                                aria-label="Team Leader"
                                title="Team Leader"
                              />
                            ) : null}
                          </div>
                          <p className="truncate text-xs text-slate-500">{emp.job_title}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap font-mono text-xs text-slate-600">
                      {emp.employee_id}
                    </td>
                    {showTeamColumn ? (
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <Link
                          to={`/teams/${member.team}`}
                          className="font-medium text-blue-600 hover:underline"
                        >
                          {member.team_name}
                        </Link>
                      </td>
                    ) : null}
                    <td className="px-4 py-3.5 whitespace-nowrap text-slate-700">
                      {emp.department}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      {onRoleChange ? (
                        <select
                          aria-label={`Role for ${emp.full_name}`}
                          value={member.role}
                          onChange={(event) => onRoleChange(member, event.target.value)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                        >
                          {TEAM_MEMBER_ROLE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-slate-700">{member.role_label}</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-xs text-slate-600 tabular-nums">
                      {formatReadableDate(member.joined_at)}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          to={`/organization/employees/${emp.id}`}
                          aria-label={`View ${emp.full_name}`}
                          title="View employee profile"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                        >
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        </Link>
                        {onSetLeader && !isLeader ? (
                          <button
                            type="button"
                            onClick={() => onSetLeader(member)}
                            aria-label={`Make ${emp.full_name} leader`}
                            title="Make team leader"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-amber-50 hover:text-amber-600"
                          >
                            <Crown className="h-4 w-4" aria-hidden="true" />
                          </button>
                        ) : null}
                        {onTransfer && transferableTeams.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => onTransfer(member)}
                            aria-label={`Transfer ${emp.full_name}`}
                            title="Transfer to another team"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-600"
                          >
                            <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
                          </button>
                        ) : null}
                        {onRemove ? (
                          <button
                            type="button"
                            onClick={() => onRemove(member)}
                            aria-label={`Remove ${emp.full_name}`}
                            title="Remove from team"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
