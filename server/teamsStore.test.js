import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ApiError,
  assertPermission,
  createOrganizationsStore,
} from './organizationsStore.js';
import { createTeamsStore } from './teamsStore.js';

function createFixture() {
  const orgStore = createOrganizationsStore('', { persist: false });
  const orgB = orgStore.createOrganization({
    name: 'Beta Labs',
    email: 'ops@betalabs.local',
    industry: 'AI',
  });
  const empB = orgStore.createEmployee(orgB.id, {
    employee_id: 'BL-101',
    full_name: 'Sam Beta',
    email: 'sam@betalabs.local',
    job_title: 'Engineer',
    department: 'Engineering',
    role: 'employee',
    joined_at: '2026-01-10',
    status: 'active',
  });
  const teamsStore = createTeamsStore(orgStore, '', { persist: false });
  return { orgStore, teamsStore, orgB, empB };
}

test('team CRUD, uniqueness, and live organization team counts work', () => {
  const { orgStore, teamsStore } = createFixture();
  const initialStats = orgStore.getStatistics(1);
  assert.equal(initialStats.total_teams, 5);

  const created = teamsStore.createTeam({
    organization: 1,
    name: 'Security Guild',
    department: 'Engineering',
    description: 'Security reviews',
    leader: 1,
    member_ids: [2, 3],
    status: 'active',
  });
  assert.equal(created.member_count, 3);
  assert.equal(orgStore.getStatistics(1).total_teams, 6);

  // Duplicate case-insensitive name in same organization rejected
  assert.throws(
    () =>
      teamsStore.createTeam({
        organization: 1,
        name: 'security guild',
        department: 'Engineering',
      }),
    (err) => err instanceof ApiError && err.status === 400
  );

  // Unsafe avatar URL rejected
  assert.throws(
    () =>
      teamsStore.updateTeam(created.id, { avatar: 'javascript:alert(1)' }, { partial: true }),
    (err) => err instanceof ApiError && err.status === 400
  );

  const updated = teamsStore.updateTeam(
    created.id,
    { status: 'archived' },
    { partial: true }
  );
  assert.equal(updated.status, 'archived');

  teamsStore.deleteTeam(created.id);
  assert.equal(orgStore.getStatistics(1).total_teams, 5);
});

test('cross-org assignments and duplicate memberships are prevented', () => {
  const { teamsStore, empB } = createFixture();

  // Cross-org leader rejected on create
  assert.throws(
    () =>
      teamsStore.createTeam({
        organization: 1,
        name: 'Invalid Cross Team',
        department: 'Engineering',
        leader: empB.id,
      }),
    (err) => err instanceof ApiError && err.status === 400
  );

  // Cross-org member rejected on add
  assert.throws(
    () => teamsStore.addMember(1, { organization_membership: empB.id }),
    (err) => err instanceof ApiError && err.status === 400
  );

  // Duplicate membership rejected
  assert.throws(
    () => teamsStore.addMember(1, { organization_membership: 3 }),
    (err) => err instanceof ApiError && err.status === 400
  );

  // Leader reassignment works and adds member if needed
  const reassigned = teamsStore.assignLeader(1, 5);
  assert.equal(reassigned.leader, 5);
});

test('member transfer, filtering, pagination, statistics, and empty-state workload work', () => {
  const { teamsStore } = createFixture();

  const teamMembers = teamsStore.listMembers(1).results;
  const targetMember = teamMembers.find((m) => m.organization_membership === 11);
  assert.ok(targetMember);

  const transferred = teamsStore.updateMember(1, targetMember.id, {
    target_team: 3,
    role: 'senior_member',
  });
  assert.equal(transferred.team, 3);
  assert.equal(transferred.role, 'senior_member');

  const filtered = teamsStore.listTeams({
    organization: 1,
    department: 'Engineering',
    status: 'active',
    page: 1,
    pageSize: 1,
  });
  assert.equal(filtered.count, 2);
  assert.equal(filtered.total_pages, 2);
  assert.equal(filtered.results.length, 1);

  const overview = teamsStore.getOverview(1);
  assert.equal(overview.total_teams, 5);
  assert.equal(overview.active_teams, 4);
  assert.ok(overview.available_employees >= 0);

  const workload = teamsStore.getWorkload(1);
  assert.equal(workload.task_module_ready, false);
  assert.equal(workload.summary.assigned_tasks, 0);
  assert.equal(workload.summary.overdue_tasks, 0);
});

test('team RBAC denies unauthorized roles', () => {
  assert.throws(
    () => assertPermission('employee', 'team.delete'),
    (err) => err instanceof ApiError && err.status === 403
  );
  assert.throws(
    () => assertPermission('team_leader', 'team.create'),
    (err) => err instanceof ApiError && err.status === 403
  );
  assert.doesNotThrow(() => assertPermission('project_manager', 'team.create'));
  assert.doesNotThrow(() => assertPermission('organization_admin', 'team.delete'));
});
