import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search, UserPlus } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  extractApiErrorMessage,
  listOrganizationEmployees,
} from '../../services/organizationService.js';
import {
  addTeamMember,
  assignTeamLeader,
  listAllTeamMemberships,
  listTeams,
  removeTeamMember,
  updateTeamMember,
} from '../../services/teamService.js';
import TeamMemberTable from '../../components/teams/TeamMemberTable.jsx';
import TeamMemberForm from '../../components/teams/TeamMemberForm.jsx';
import ConfirmDialog from '../../components/organization/ConfirmDialog.jsx';

export default function TeamMembers() {
  const { activeOrgId, activeOrganization, showToast } = useOrganization();

  const [teams, setTeams] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [memberships, setMemberships] = useState([]);
  const [teamFilter, setTeamFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('add');
  const [activeMember, setActiveMember] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  const [removingTarget, setRemovingTarget] = useState(null);
  const [removing, setRemoving] = useState(false);

  const loadData = useCallback(
    async (signal) => {
      if (!activeOrgId) return;
      setLoading(true);
      setError('');
      try {
        const [teamsData, employeesData, membershipData] = await Promise.all([
          listTeams({ organization: activeOrgId, page_size: 50 }, signal),
          listOrganizationEmployees(activeOrgId, { page_size: 50, sort: 'full_name' }, signal),
          listAllTeamMemberships(
            {
              organization: activeOrgId,
              team: teamFilter !== 'all' ? teamFilter : undefined,
              search: search.trim() || undefined,
            },
            signal
          ),
        ]);
        setTeams(Array.isArray(teamsData?.results) ? teamsData.results : []);
        setEmployees(Array.isArray(employeesData?.results) ? employeesData.results : []);
        setMemberships(Array.isArray(membershipData?.results) ? membershipData.results : []);
      } catch (err) {
        if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
        setError(extractApiErrorMessage(err, 'Unable to load team member assignments.'));
      } finally {
        setLoading(false);
      }
    },
    [activeOrgId, teamFilter, search]
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => loadData(controller.signal), 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadData]);

  const handleSubmit = async (payload) => {
    setSubmitting(true);
    setModalError('');
    try {
      if (modalMode === 'transfer' && activeMember) {
        await updateTeamMember(activeMember.team, activeMember.id, payload);
        showToast('Member transferred.');
      } else {
        const targetTeamId = payload.team_id || teams[0]?.id;
        if (!targetTeamId) {
          setModalError('Select a team first.');
          setSubmitting(false);
          return;
        }
        await addTeamMember(targetTeamId, {
          organization_membership: payload.organization_membership,
          role: payload.role,
        });
        showToast('Member assigned to team.');
      }
      setModalOpen(false);
      loadData();
    } catch (err) {
      setModalError(extractApiErrorMessage(err, 'Could not save assignment.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoleChange = async (member, role) => {
    try {
      if (role === 'team_leader') {
        await assignTeamLeader(member.team, member.organization_membership);
        showToast(`Assigned ${member.employee?.full_name || 'member'} as Team Leader.`);
      } else {
        await updateTeamMember(member.team, member.id, { role });
        showToast('Updated team member role.');
      }
      loadData();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Could not update role.'), 'error');
    }
  };

  const handleSetLeader = async (member) => {
    try {
      await assignTeamLeader(member.team, member.organization_membership);
      showToast(`${member.employee?.full_name || 'Member'} is now Team Leader.`);
      loadData();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Could not assign leader.'), 'error');
    }
  };

  const handleConfirmRemove = async () => {
    if (!removingTarget) return;
    setRemoving(true);
    try {
      await removeTeamMember(removingTarget.team, removingTarget.id);
      setRemovingTarget(null);
      showToast('Member removed from team.');
      loadData();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to remove member.'), 'error');
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Team Members
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {activeOrganization
              ? `Manage member assignments, roles, leaders, and transfers across ${activeOrganization.name} teams.`
              : 'Select an organization to manage team memberships.'}
          </p>
        </div>

        <button
          type="button"
          disabled={teams.length === 0 || employees.length === 0}
          onClick={() => {
            setModalMode('add');
            setActiveMember(null);
            setModalError('');
            setModalOpen(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          Assign Member
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-12">
        <div className="relative sm:col-span-7">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search member name, employee ID, team, or role..."
            aria-label="Search team memberships"
            className="w-full rounded-lg border border-slate-200 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
        <div className="sm:col-span-5">
          <select
            value={teamFilter}
            onChange={(event) => setTeamFilter(event.target.value)}
            aria-label="Filter by team"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="all">All Teams ({memberships.length} shown)</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => loadData()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : null}

      <TeamMemberTable
        members={memberships}
        loading={loading}
        showTeamColumn
        availableTeams={teams}
        onRoleChange={handleRoleChange}
        onSetLeader={handleSetLeader}
        onTransfer={(member) => {
          setModalMode('transfer');
          setActiveMember(member);
          setModalError('');
          setModalOpen(true);
        }}
        onRemove={setRemovingTarget}
      />

      <TeamMemberForm
        open={modalOpen}
        mode={modalMode}
        member={activeMember}
        teams={teams}
        employees={employees}
        existingMemberIds={[]}
        submitting={submitting}
        serverError={modalError}
        onSubmit={handleSubmit}
        onCancel={() => setModalOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(removingTarget)}
        title="Remove Team Member"
        description={`Remove "${removingTarget?.employee?.full_name || ''}" from "${removingTarget?.team_name || ''}"?`}
        confirmLabel="Remove Member"
        isDestructive
        loading={removing}
        onConfirm={handleConfirmRemove}
        onCancel={() => setRemovingTarget(null)}
      />
    </div>
  );
}
