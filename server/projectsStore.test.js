import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ApiError,
  assertPermission,
  createOrganizationsStore,
} from './organizationsStore.js';
import { createTeamsStore } from './teamsStore.js';
import { createProjectsStore } from './projectsStore.js';

function createFixture() {
  const orgStore = createOrganizationsStore('', { persist: false });
  const teamStore = createTeamsStore(orgStore, '', { persist: false });
  const projectStore = createProjectsStore(orgStore, teamStore, '', { persist: false });
  return { orgStore, teamStore, projectStore };
}

test('projects store seeds 5 projects for primary org and syncs live counts into org & team stats', () => {
  const { orgStore, teamStore, projectStore } = createFixture();
  const list = projectStore.listProjects({ organization: 1 });
  assert.equal(list.count, 5);

  const orgStats = orgStore.getStatistics(1);
  assert.equal(orgStats.total_projects, 5);

  const teamStats = teamStore.getStatistics(1);
  assert.equal(teamStats.assigned_projects_count, 1);

  const stats = projectStore.getStatistics(1);
  assert.equal(stats.total_projects, 5);
  assert.equal(stats.active_projects, 2);
  assert.equal(stats.planning_projects, 1);
  assert.equal(stats.on_hold_projects, 1);
  assert.equal(stats.completed_projects, 1);
  assert.equal(stats.task_module_ready, false);
});

test('project progress reports honest unavailable state ready for Phase 7', () => {
  const { projectStore } = createFixture();
  const progress = projectStore.getProgress(1);
  assert.equal(progress.task_module_ready, false);
  assert.equal(progress.progress_percent, null);
  assert.equal(progress.progress_status, 'not_started');
  assert.equal(progress.total_tasks, 0);
  assert.equal(progress.completed_tasks, 0);
  assert.equal(progress.milestones_total, 3);
  assert.equal(progress.milestones_completed, 1);
});

test('create, update, archive, and delete project enforce validation and live counts', () => {
  const { orgStore, projectStore } = createFixture();

  // Duplicate key rejected
  assert.throws(
    () =>
      projectStore.createProject({
        organization: 1,
        name: 'Duplicate Key Test',
        project_key: 'team-001',
        start_date: '2026-12-01',
        end_date: '2027-02-01',
      }),
    (err) => err instanceof ApiError && err.status === 400 && Boolean(err.fields?.project_key)
  );

  // Invalid date range rejected
  assert.throws(
    () =>
      projectStore.createProject({
        organization: 1,
        name: 'Bad Dates Project',
        project_key: 'TEAM-099',
        start_date: '2027-03-10',
        end_date: '2027-03-01',
      }),
    (err) => err instanceof ApiError && err.status === 400 && Boolean(err.fields?.end_date)
  );

  // Negative budget rejected
  assert.throws(
    () =>
      projectStore.createProject({
        organization: 1,
        name: 'Bad Budget Project',
        project_key: 'TEAM-098',
        start_date: '2026-12-01',
        budget: -500,
      }),
    (err) => err instanceof ApiError && err.status === 400 && Boolean(err.fields?.budget)
  );

  // Unsafe logo URL rejected
  assert.throws(
    () =>
      projectStore.createProject({
        organization: 1,
        name: 'Bad Logo Project',
        project_key: 'TEAM-097',
        start_date: '2026-12-01',
        logo: 'javascript:alert(1)',
      }),
    (err) => err instanceof ApiError && err.status === 400 && Boolean(err.fields?.logo)
  );

  const created = projectStore.createProject({
    organization: 1,
    name: 'Mobile Companion App',
    project_key: 'MOB-101',
    team: 2,
    manager: 4,
    member_ids: [2, 6],
    start_date: '2027-01-01',
    end_date: '2027-06-30',
    priority: 'high',
    status: 'active',
    budget: 95000,
  });
  assert.equal(created.project_key, 'MOB-101');
  assert.equal(created.member_count, 3); // manager + 2 members
  assert.equal(orgStore.getStatistics(1).total_projects, 6);

  const archived = projectStore.updateProject(created.id, { archived: true }, { partial: true });
  assert.equal(archived.archived, true);
  assert.equal(orgStore.getStatistics(1).total_projects, 5);
  assert.equal(projectStore.listProjects({ organization: 1, archived: 'true' }).count, 1);

  projectStore.deleteProject(created.id);
  assert.throws(() => projectStore.getProject(created.id), (err) => err.status === 404);
});

test('cross-organization team, manager, and members are rejected', () => {
  const { orgStore, teamStore, projectStore } = createFixture();
  const orgB = orgStore.createOrganization({
    name: 'Second Org',
    email: 'ops@second.local',
  });
  const empB = orgStore.createEmployee(orgB.id, {
    employee_id: 'SEC-001',
    full_name: 'Jordan Lee',
    email: 'jordan@second.local',
    job_title: 'Lead',
    department: 'Engineering',
    role: 'project_manager',
    joined_at: '2026-01-10',
    status: 'active',
  });
  const teamB = teamStore.createTeam({
    organization: orgB.id,
    name: 'External Team',
    department: 'Engineering',
    status: 'active',
  });

  assert.throws(
    () =>
      projectStore.createProject({
        organization: 1,
        name: 'Cross Org Team',
        project_key: 'XORG-1',
        team: teamB.id,
        start_date: '2027-01-01',
      }),
    (err) => err instanceof ApiError && err.status === 400 && Boolean(err.fields?.team)
  );

  assert.throws(
    () =>
      projectStore.createProject({
        organization: 1,
        name: 'Cross Org Manager',
        project_key: 'XORG-2',
        manager: empB.id,
        start_date: '2027-01-01',
      }),
    (err) => err instanceof ApiError && err.status === 400 && Boolean(err.fields?.manager)
  );

  assert.throws(
    () => projectStore.addMember(1, { organization_membership: empB.id, role: 'contributor' }),
    (err) =>
      err instanceof ApiError &&
      err.status === 400 &&
      Boolean(err.fields?.organization_membership)
  );
});

test('project member CRUD prevents duplicates and milestone CRUD toggles completed_at', () => {
  const { projectStore } = createFixture();

  // Duplicate member rejected (TF-1003 id 3 already in project 1)
  assert.throws(
    () => projectStore.addMember(1, { organization_membership: 3, role: 'contributor' }),
    (err) => err instanceof ApiError && err.status === 400
  );

  const added = projectStore.addMember(1, { organization_membership: 9, role: 'viewer' });
  assert.equal(added.role, 'viewer');

  const updatedMember = projectStore.updateMember(1, added.id, { role: 'lead' });
  assert.equal(updatedMember.role, 'lead');

  projectStore.removeMember(1, added.id);
  assert.equal(projectStore.listMembers(1).results.some((m) => m.id === added.id), false);

  const milestone = projectStore.createMilestone(1, {
    title: 'Security Review',
    description: 'Complete penetration testing sign-off.',
    due_date: '2027-01-10',
    status: 'not_started',
  });
  assert.equal(milestone.completed_at, null);

  const completed = projectStore.updateMilestone(milestone.id, { status: 'completed' });
  assert.ok(completed.completed_at);

  const reopened = projectStore.updateMilestone(milestone.id, { status: 'in_progress' });
  assert.equal(reopened.completed_at, null);

  projectStore.deleteMilestone(milestone.id);
  assert.equal(
    projectStore.listMilestones(1).results.some((m) => m.id === milestone.id),
    false
  );
});

test('search, filter, sort, pagination, and RBAC permission checks work cleanly', () => {
  const { projectStore } = createFixture();

  const searchRes = projectStore.listProjects({ organization: 1, search: 'TEAM-002' });
  assert.equal(searchRes.count, 1);
  assert.equal(searchRes.results[0].name, 'Design System v2 Rollout');

  const activeHigh = projectStore.listProjects({
    organization: 1,
    status: 'active',
    priority: 'high',
  });
  assert.equal(activeHigh.count, 1);

  const paged = projectStore.listProjects({
    organization: 1,
    sort: 'name',
    page: 1,
    pageSize: 2,
  });
  assert.equal(paged.results.length, 2);
  assert.equal(paged.total_pages, 3);

  assert.doesNotThrow(() => assertPermission('employee', 'project.view'));
  assert.throws(
    () => assertPermission('employee', 'project.delete'),
    (err) => err instanceof ApiError && err.status === 403
  );
  assert.throws(
    () => assertPermission('project_manager', 'project.delete'),
    (err) => err instanceof ApiError && err.status === 403
  );
  assert.doesNotThrow(() => assertPermission('organization_admin', 'project.delete'));
});
