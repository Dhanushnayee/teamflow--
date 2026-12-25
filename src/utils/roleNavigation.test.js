import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRoleNavigation,
  getNavTierBadgeLabel,
  getRouteAccessPolicy,
  normalizeNavRoleTier,
} from './navigationConfig.js';
import { getPermissionsForRole } from '../../server/organizationsStore.js';

function flatIds(groups) {
  return groups.flatMap((g) => g.items.map((item) => item.id));
}

function findLabel(groups, id) {
  for (const g of groups) {
    const match = g.items.find((i) => i.id === id);
    if (match) return match.label;
  }
  return null;
}

test('admin sidebar contains all 12 groups including org settings, admin workflows, and integrations', () => {
  const adminNav = buildRoleNavigation({
    role: 'organization_admin',
    permissions: getPermissionsForRole('organization_admin'),
  });
  const groupIds = adminNav.map((g) => g.id);
  const itemIds = flatIds(adminNav);

  assert.equal(groupIds.length, 13);
  assert.ok(groupIds.includes('integrations'));
  assert.ok(groupIds.includes('organization'));
  assert.ok(groupIds.includes('insights'));
  assert.ok(groupIds.includes('whiteboard'));
  for (const expected of [
    'my-workspace',
    'organization-details',
    'organization-settings',
    'organization-employees',
    'create-project',
    'create-team',
    'workflow-settings',
    'automation-rules',
    'calendar-organization',
    'files-all',
    'integrations-center',
    'workspace-settings',
  ]) {
    assert.ok(itemIds.includes(expected), `Admin should see ${expected}`);
  }
  assert.equal(findLabel(adminNav, 'all-projects'), 'All Projects');
  assert.equal(findLabel(adminNav, 'all-tasks'), 'All Tasks');
  assert.equal(findLabel(adminNav, 'all-teams'), 'All Teams');
  assert.equal(getNavTierBadgeLabel('organization_admin'), 'Admin');
});

test('manager sidebar hides admin-only items, applies role labels, and drops empty integrations group', () => {
  const managerNav = buildRoleNavigation({
    role: 'project_manager',
    permissions: getPermissionsForRole('project_manager'),
  });
  const groupIds = managerNav.map((g) => g.id);
  const itemIds = flatIds(managerNav);

  assert.equal(groupIds.includes('integrations'), false);
  assert.ok(groupIds.includes('organization'));
  assert.ok(groupIds.includes('insights'));

  for (const forbidden of [
    'organization-details',
    'organization-settings',
    'create-team',
    'workflow-settings',
    'automation-rules',
    'calendar-organization',
    'files-all',
    'integrations-center',
  ]) {
    assert.equal(itemIds.includes(forbidden), false, `Manager must NOT see ${forbidden}`);
  }

  for (const expected of [
    'my-workspace',
    'organization-overview',
    'organization-employees',
    'create-project',
    'create-task',
    'task-templates',
    'meeting-minutes-dir',
    'decision-register',
    'reports',
    'analytics',
    'ai-projects',
  ]) {
    assert.ok(itemIds.includes(expected), `Manager should see ${expected}`);
  }

  assert.equal(findLabel(managerNav, 'all-projects'), 'All Assigned Projects');
  assert.equal(findLabel(managerNav, 'all-tasks'), 'Team Tasks');
  assert.equal(findLabel(managerNav, 'all-teams'), 'My Teams');
  assert.equal(getNavTierBadgeLabel('project_manager'), 'Manager');
});

test('employee sidebar hides empty organization, insights, and integrations groups and restricted tools', () => {
  const empNav = buildRoleNavigation({
    role: 'employee',
    permissions: getPermissionsForRole('employee'),
  });
  const groupIds = empNav.map((g) => g.id);
  const itemIds = flatIds(empNav);

  assert.equal(groupIds.includes('organization'), false);
  assert.equal(groupIds.includes('insights'), false);
  assert.equal(groupIds.includes('integrations'), false);

  for (const forbidden of [
    'overview',
    'organization-overview',
    'organization-details',
    'organization-employees',
    'organization-settings',
    'projects-overview',
    'create-project',
    'tasks-overview',
    'all-tasks',
    'create-task',
    'task-templates',
    'workflow-settings',
    'automation-rules',
    'teams-overview',
    'create-team',
    'meeting-minutes-dir',
    'decision-register',
    'calendar-all',
    'calendar-projects',
    'calendar-organization',
    'files-all',
    'reports',
    'analytics',
    'meeting-analytics',
    'ai-projects',
    'workspace-settings',
  ]) {
    assert.equal(itemIds.includes(forbidden), false, `Employee must NOT see ${forbidden}`);
  }

  for (const expected of [
    'my-workspace',
    'all-projects',
    'project-timeline',
    'my-tasks',
    'kanban-board',
    'task-calendar',
    'all-teams',
    'team-members',
    'messages',
    'calendar-my',
    'calendar-team',
    'meetings',
    'files-mine',
    'files-shared',
    'ai-dashboard',
    'ai-tasks',
    'my-profile',
    'settings',
    'notification-settings',
    'account-settings',
  ]) {
    assert.ok(itemIds.includes(expected), `Employee should see ${expected}`);
  }

  assert.equal(findLabel(empNav, 'all-projects'), 'My Projects');
  assert.equal(findLabel(empNav, 'all-teams'), 'My Teams');
  assert.equal(getNavTierBadgeLabel('employee'), 'Employee');
});

test('multi-org role tier normalization and route access policies resolve properly', () => {
  assert.equal(normalizeNavRoleTier('super_admin'), 'admin');
  assert.equal(normalizeNavRoleTier('organization_owner'), 'admin');
  assert.equal(normalizeNavRoleTier('organization_admin'), 'admin');
  assert.equal(normalizeNavRoleTier('project_manager'), 'manager');
  assert.equal(normalizeNavRoleTier('team_leader'), 'manager');
  assert.equal(normalizeNavRoleTier('employee'), 'employee');
  assert.equal(normalizeNavRoleTier('guest'), 'employee');

  const teamLeaderNav = buildRoleNavigation({
    role: 'team_leader',
    permissions: getPermissionsForRole('team_leader'),
  });
  assert.equal(flatIds(teamLeaderNav).includes('create-project'), false);
  assert.equal(flatIds(teamLeaderNav).includes('workspace-settings'), false);

  const orgSettingsPolicy = getRouteAccessPolicy('/organization/settings');
  assert.deepEqual(orgSettingsPolicy?.allowedTiers, ['admin']);
  assert.equal(orgSettingsPolicy?.requiredPermission, 'organization.settings.manage');

  const analyticsPolicy = getRouteAccessPolicy('/analytics');
  assert.deepEqual(analyticsPolicy?.allowedTiers, ['admin', 'manager']);
  assert.equal(analyticsPolicy?.requiredPermission, 'analytics.view');
});
