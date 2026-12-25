import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  Calendar,
  Crown,
  FolderKanban,
  Mail,
  Phone,
  Settings,
  UserPlus,
  Users,
} from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  extractApiErrorMessage,
  listOrganizationEmployees,
} from '../../services/organizationService.js';
import {
  addTeamMember,
  assignTeamLeader,
  getTeam,
  getTeamStatistics,
  getTeamWorkload,
  listTeamMembers,
  listTeams,
  removeTeamMember,
  updateTeamMember,
} from '../../services/teamService.js';
import {
  formatReadableDate,
  formatRelativeTimestamp,
  getInitials,
} from '../../utils/organizationHelpers.js';
import {
  safeAvatarUrl,
  TEAM_STATUS_DOT,
  TEAM_STATUS_TEXT,
} from '../../utils/teamHelpers.js';
import TeamMemberTable from '../../components/teams/TeamMemberTable.jsx';
import TeamMemberForm from '../../components/teams/TeamMemberForm.jsx';
import TeamWorkload from '../../components/teams/TeamWorkload.jsx';
import ConfirmDialog from '../../components/organization/ConfirmDialog.jsx';

export default function TeamDetails() {
  const { teamId } = useParams();
  const { activeOrgId, showToast } = useOrganization();

  const [team, setTeam] = useState(null);
  const [members, setMembers] = useState([]);
  const [stats, setStats] = useState(null);
  const [workload, setWorkload] = useState(null);
  const [orgEmployees, setOrgEmployees] = useState([]);
  const [orgTeams, setOrgTeams] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [memberModalMode, setMemberModalMode] = useState('add');
  const [activeMember, setActiveMember] = useState(null);
  const [submittingMember, setSubmittingMember] = useState(false);
  const [memberError, setMemberError] = useState('');

  const [removingMember, setRemovingMember] = useState(null);
  const [removing, setRemoving] = useState(false);

  const loadAll = useCallback(
    async (signal) => {
      if (!teamId) return;
      setLoading(true);
      setError('');
      try {
        const [teamData, memberData, statsData, workloadData] = await Promise.all([
          getTeam(teamId, signal),
          listTeamMembers(teamId, {}, signal),
          getTeamStatistics(teamId, signal),
          getTeamWorkload(teamId, signal),
        ]);
        setTeam(teamData);
        setMembers(Array.isArray(memberData?.results) ? memberData.results : []);
        setStats(statsData);
        setWorkload(workloadData);

        const orgId = teamData.organization || activeOrgId;
        if (orgId) {
          const [empData, allTeamsData] = await Promise.all([
            listOrganizationEmployees(orgId, { page_size: 50, sort: 'full_name' }, signal),
            listTeams({ organization: orgId, page_size: 50 }, signal),
          ]);
          setOrgEmployees(Array.isArray(empData?.results) ? empData.results : []);
          setOrgTeams(Array.isArray(allTeamsData?.results) ? allTeamsData.results : []);
        }
      } catch (err) {
        if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
        setError(extractApiErrorMessage(err, 'Unable to load team details.'));
      } finally {
        setLoading(false);
      }
    },
    [teamId, activeOrgId]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadAll(controller.signal);
    return () => controller.abort();
  }, [loadAll]);

  const handleMemberSubmit = async (payload) => {
    if (!team) return;
    setSubmittingMember(true);
    setMemberError('');
    try {
      if (memberModalMode === 'transfer' && activeMember) {
        await updateTeamMember(team.id, activeMember.id, payload);
        showToast('Member transferred to selected team.');
      } else {
        await addTeamMember(team.id, {
          organization_membership: payload.organization_membership,
          role: payload.role,
        });
        showToast('Added member to team.');
      }
      setMemberModalOpen(false);
      loadAll();
    } catch (err) {
      setMemberError(extractApiErrorMessage(err, 'Operation failed.'));
    } finally {
      setSubmittingMember(false);
    }
  };

  const handleRoleChange = async (member, nextRole) => {
    if (!team) return;
    try {
      if (nextRole === 'team_leader') {
        await assignTeamLeader(team.id, member.organization_membership);
        showToast(`Assigned ${member.employee?.full_name || 'member'} as Team Leader.`);
      } else {
        await updateTeamMember(team.id, member.id, { role: nextRole });
        showToast('Member role updated.');
      }
      loadAll();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Could not update role.'), 'error');
    }
  };

  const handleSetLeader = async (member) => {
    if (!team) return;
    try {
      await assignTeamLeader(team.id, member.organization_membership);
      showToast(`${member.employee?.full_name || 'Member'} is now Team Leader.`);
      loadAll();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Could not assign leader.'), 'error');
    }
  };

  const handleConfirmRemove = async () => {
    if (!team || !removingMember) return;
    setRemoving(true);
    try {
      await removeTeamMember(team.id, removingMember.id);
      setRemovingMember(null);
      showToast('Member removed from team.');
      loadAll();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to remove member.'), 'error');
    } finally {
      setRemoving(false);
    }
  };

  if (loading && !team) {
    return (
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (error || !team) {
    return (
      <div className="mx-auto max-w-4xl rounded-xl border border-rose-200 bg-white p-10 text-center">
        <h1 className="text-lg font-semibold text-slate-900">Team Not Found</h1>
        <p className="mt-1 text-sm text-slate-500">{error || 'This team may have been removed.'}</p>
        <Link
          to="/teams/directory"
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          Back to Teams Directory
        </Link>
      </div>
    );
  }

  const avatarSrc = safeAvatarUrl(team.avatar);
  const leader = team.leader_details;
  const existingIds = members.map((m) => m.organization_membership);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <Link
          to="/teams/directory"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-blue-600"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Teams Directory
        </Link>
      </div>

      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4">
          {avatarSrc ? (
            <img
              src={avatarSrc}
              alt={`${team.name} avatar`}
              width={56}
              height={56}
              decoding="async"
              className="h-14 w-14 shrink-0 rounded-xl border border-slate-200 object-cover"
            />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-lg font-bold text-white">
              {getInitials(team.name)}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {team.name}
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                  TEAM_STATUS_TEXT[team.status] || 'text-slate-600'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    TEAM_STATUS_DOT[team.status] || 'bg-slate-400'
                  }`}
                  aria-hidden="true"
                />
                {team.status_label || team.status}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {team.department} · Created {formatReadableDate(team.created_at)}
            </p>
            <p className="mt-2 max-w-3xl text-sm text-slate-600">
              {team.description || 'No description added for this team yet.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setMemberModalMode('add');
              setActiveMember(null);
              setMemberError('');
              setMemberModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Add Member
          </button>
          <Link
            to={`/teams/${team.id}/settings`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            Team Settings
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Team Members</p>
            <Users className="h-4 w-4 text-blue-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {stats?.member_count ?? members.length}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {stats?.active_member_count ?? 0} active status
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Assigned Projects</p>
            <FolderKanban className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {stats?.assigned_projects_count ?? 0}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Active assigned projects</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Created Date</p>
            <Calendar className="h-4 w-4 text-slate-500" aria-hidden="true" />
          </div>
          <p className="mt-2 text-lg font-semibold text-slate-900">
            {formatReadableDate(team.created_at)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">{team.organization_name}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Team Leader</h2>
            <Crown className="h-4 w-4 text-amber-500" aria-hidden="true" />
          </div>

          {leader ? (
            <div className="mt-4 space-y-3">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-xs font-bold text-white">
                  {getInitials(leader.full_name)}
                </span>
                <div className="min-w-0">
                  <Link
                    to={`/organization/employees/${leader.id}`}
                    className="block truncate font-semibold text-slate-900 hover:text-blue-600"
                  >
                    {leader.full_name}
                  </Link>
                  <p className="truncate text-xs text-slate-500">
                    {leader.job_title} · {leader.employee_id}
                  </p>
                </div>
              </div>
              <div className="space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
                <p className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  <span className="truncate">{leader.email}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  <span>{leader.phone || 'No phone listed'}</span>
                </p>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-500">
              No team leader assigned yet. Assign one from the roster below or Team Settings.
            </p>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4">
          <h2 className="text-base font-semibold text-slate-900">Assigned Projects</h2>
          <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
            <FolderKanban className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
            <p className="mt-2 text-sm font-medium text-slate-700">No projects assigned yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Project assignments connect once the Project Management module is implemented.
            </p>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-blue-600" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">Recent Activities</h2>
          </div>
          <div className="mt-3 divide-y divide-slate-100">
            {stats?.recent_activities?.length ? (
              stats.recent_activities.slice(0, 5).map((item) => (
                <div key={item.id} className="py-2.5">
                  <p className="text-xs leading-snug text-slate-800">{item.description}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                    {formatRelativeTimestamp(item.created_at)}
                  </p>
                </div>
              ))
            ) : (
              <p className="py-6 text-xs text-slate-500">No team activity recorded yet.</p>
            )}
          </div>
        </section>
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">Team Member Directory</h2>
          <span className="text-xs text-slate-500 tabular-nums">
            {members.length} {members.length === 1 ? 'member' : 'members'}
          </span>
        </div>
        <TeamMemberTable
          members={members}
          loading={loading}
          leaderMembershipId={team.leader}
          availableTeams={orgTeams}
          onRoleChange={handleRoleChange}
          onSetLeader={handleSetLeader}
          onTransfer={(member) => {
            setMemberModalMode('transfer');
            setActiveMember(member);
            setMemberError('');
            setMemberModalOpen(true);
          }}
          onRemove={setRemovingMember}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Team Workload</h2>
        <TeamWorkload workload={workload} loading={loading} />
      </section>

      <TeamMemberForm
        open={memberModalOpen}
        mode={memberModalMode}
        member={activeMember}
        teams={memberModalMode === 'transfer' ? orgTeams : []}
        employees={orgEmployees}
        existingMemberIds={memberModalMode === 'add' ? existingIds : []}
        submitting={submittingMember}
        serverError={memberError}
        onSubmit={handleMemberSubmit}
        onCancel={() => setMemberModalOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(removingMember)}
        title="Remove Team Member"
        description={`Remove "${removingMember?.employee?.full_name || ''}" from "${team.name}"? They will remain in the organization employee directory.`}
        confirmLabel="Remove Member"
        isDestructive
        loading={removing}
        onConfirm={handleConfirmRemove}
        onCancel={() => setRemovingMember(null)}
      />
    </div>
  );
}
