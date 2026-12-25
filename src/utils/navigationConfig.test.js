import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SIDEBAR_GROUPS,
  findRouteByPath,
  flattenNavItems,
  getDefaultOpenGroups,
  getGroupIdForPath,
  searchNavItems,
} from './navigationConfig.js';

test('sidebar configuration contains all 13 groups and 65 unique paths', () => {
  assert.equal(SIDEBAR_GROUPS.length, 13);
  const items = flattenNavItems();
  assert.equal(items.length, 65);
  const uniquePaths = new Set(items.map((item) => item.path));
  assert.equal(uniquePaths.size, 65);
});

test('findRouteByPath resolves exact routes, dynamic profiles/teams, and trailing slashes', () => {
  const overview = findRouteByPath('/');
  assert.equal(overview?.label, 'Overview');
  assert.equal(overview?.groupLabel, 'Workspace');

  const board = findRouteByPath('/tasks/board/');
  assert.equal(board?.label, 'Kanban Board');
  assert.equal(board?.groupId, 'task-management');

  const employeeProfile = findRouteByPath('/organization/employees/12');
  assert.equal(employeeProfile?.label, 'Employee Profile');
  assert.equal(employeeProfile?.groupId, 'organization');

  const teamDetails = findRouteByPath('/teams/3');
  assert.equal(teamDetails?.label, 'Team Details');
  assert.equal(teamDetails?.groupId, 'team-management');

  const teamSettings = findRouteByPath('/teams/3/settings');
  assert.equal(teamSettings?.label, 'Team Settings');
  assert.equal(teamSettings?.groupId, 'team-management');

  const projectDetails = findRouteByPath('/projects/1');
  assert.equal(projectDetails?.label, 'Project Details');
  assert.equal(projectDetails?.groupId, 'project-management');

  const projectMilestones = findRouteByPath('/projects/1/milestones');
  assert.equal(projectMilestones?.label, 'Project Milestones');
  assert.equal(projectMilestones?.groupId, 'project-management');

  const projectSettings = findRouteByPath('/projects/1/settings');
  assert.equal(projectSettings?.label, 'Project Settings');
  assert.equal(projectSettings?.groupId, 'project-management');

  const taskDetails = findRouteByPath('/tasks/42');
  assert.equal(taskDetails?.label, 'Task Details');
  assert.equal(taskDetails?.groupId, 'task-management');

  const meetings = findRouteByPath('/meetings');
  assert.equal(meetings?.label, 'Meetings');
  assert.equal(meetings?.groupId, 'calendar');

  const upcoming = findRouteByPath('/calendar/upcoming');
  assert.equal(upcoming?.label, 'Upcoming Events');
  assert.equal(upcoming?.groupId, 'calendar');

  const eventDetails = findRouteByPath('/calendar/events/9');
  assert.equal(eventDetails?.label, 'Event Details');
  assert.equal(eventDetails?.groupId, 'calendar');

  const activity = findRouteByPath('/activity');
  assert.equal(activity?.label, 'Activity Center');
  assert.equal(activity?.groupId, 'communication');

  const notifSettings = findRouteByPath('/settings/notifications');
  assert.equal(notifSettings?.label, 'Notification Settings');
  assert.equal(notifSettings?.groupId, 'preferences');

  const editProfile = findRouteByPath('/profile/edit');
  assert.equal(editProfile?.label, 'Edit Profile');
  assert.equal(editProfile?.groupId, 'preferences');

  const appearance = findRouteByPath('/settings/appearance');
  assert.equal(appearance?.label, 'Appearance');
  assert.equal(appearance?.groupId, 'preferences');

  const branding = findRouteByPath('/settings/branding');
  assert.equal(branding?.label, 'Organization Branding');
  assert.equal(branding?.groupId, 'preferences');

  const templates = findRouteByPath('/tasks/templates');
  assert.equal(templates?.label, 'Task Templates');
  assert.equal(templates?.groupId, 'task-management');

  const workflows = findRouteByPath('/tasks/workflows');
  assert.equal(workflows?.label, 'Workflow Settings');
  assert.equal(workflows?.groupId, 'task-management');
  assert.equal(workflows?.adminOnly, true);

  const automations = findRouteByPath('/tasks/automations');
  assert.equal(automations?.label, 'Automation Rules');
  assert.equal(automations?.groupId, 'task-management');
  assert.equal(automations?.adminOnly, true);

  assert.equal(findRouteByPath('/files')?.label, 'All Files');
  assert.equal(findRouteByPath('/files/folders/2')?.label, 'Folder Details');
  assert.equal(findRouteByPath('/files/5/versions')?.label, 'Version History');
  assert.equal(findRouteByPath('/files/5/sharing')?.label, 'Sharing Settings');
  assert.equal(findRouteByPath('/files/5')?.label, 'File Details');

  assert.equal(findRouteByPath('/discussions/teams')?.label, 'Team Discussions');
  assert.equal(findRouteByPath('/discussions/projects')?.label, 'Project Discussions');
  assert.equal(findRouteByPath('/meeting-minutes')?.label, 'Meeting Minutes');
  assert.equal(findRouteByPath('/decisions')?.label, 'Decision Register');
  assert.equal(findRouteByPath('/analytics/meetings')?.label, 'Meeting Analytics');
  assert.equal(findRouteByPath('/meetings/7')?.label, 'Meeting Details');
  assert.equal(findRouteByPath('/meetings/7/agenda')?.label, 'Meeting Agenda');
  assert.equal(findRouteByPath('/meetings/7/minutes')?.label, 'Meeting Minutes');
  assert.equal(findRouteByPath('/meetings/7/action-items')?.label, 'Action Items');
  assert.equal(findRouteByPath('/meetings/7/attendance')?.label, 'Attendance');

  assert.equal(findRouteByPath('/ai')?.label, 'AI Assistant');
  assert.equal(findRouteByPath('/ai')?.groupId, 'ai-assistant');
  assert.equal(findRouteByPath('/ai/tasks')?.label, 'Task Assistant');
  assert.equal(findRouteByPath('/ai/meetings')?.label, 'Meeting Assistant');
  assert.equal(findRouteByPath('/ai/projects')?.label, 'Project Insights');
  assert.equal(findRouteByPath('/ai/documents')?.label, 'Document Assistant');
  assert.equal(findRouteByPath('/ai/workload')?.label, 'Workload Insights');
  assert.equal(findRouteByPath('/ai/usage')?.label, 'AI Usage & Costs');
  assert.equal(findRouteByPath('/ai/conversations/3')?.label, 'AI Conversation');
  assert.equal(findRouteByPath('/ai/conversations/3')?.groupId, 'ai-assistant');

  assert.equal(findRouteByPath('/integrations')?.label, 'Integration Center');
  assert.equal(findRouteByPath('/integrations')?.groupId, 'integrations');
  assert.equal(findRouteByPath('/integrations/connected')?.label, 'Connected Apps');
  assert.equal(findRouteByPath('/integrations/webhooks')?.label, 'Webhooks');
  assert.equal(findRouteByPath('/integrations/activity')?.label, 'Integration Activity');
  assert.equal(findRouteByPath('/integrations/4')?.label, 'Integration Details');
  assert.equal(findRouteByPath('/whiteboards')?.label, 'All Boards');
  assert.equal(findRouteByPath('/whiteboards')?.groupId, 'whiteboard');
  assert.equal(findRouteByPath('/whiteboards/42')?.label, 'Whiteboard Editor');

  assert.equal(findRouteByPath('/does-not-exist'), null);
});

test('getGroupIdForPath returns the owning sidebar group', () => {
  assert.equal(getGroupIdForPath('/analytics'), 'insights');
  assert.equal(getGroupIdForPath('/organization/employees'), 'organization');
  assert.equal(getGroupIdForPath('/calendar/team'), 'calendar');
  assert.equal(getGroupIdForPath('/profile'), 'preferences');
  assert.equal(getGroupIdForPath('/files/projects'), 'documents');
  assert.equal(getGroupIdForPath('/ai/tasks'), 'ai-assistant');
  assert.equal(getGroupIdForPath('/unknown'), null);
});

test('searchNavItems filters across label, group, and path', () => {
  assert.deepEqual(searchNavItems(''), []);
  const kanban = searchNavItems('kanban');
  assert.equal(kanban.length, 1);
  assert.equal(kanban[0].path, '/tasks/board');

  const projectMatches = searchNavItems('Project Management');
  assert.equal(projectMatches.length, 4);
});

test('getDefaultOpenGroups marks every group expanded by default', () => {
  const openMap = getDefaultOpenGroups();
  assert.equal(Object.keys(openMap).length, 13);
  assert.equal(Object.values(openMap).every(Boolean), true);
});
