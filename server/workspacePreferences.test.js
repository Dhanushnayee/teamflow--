import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createOrganizationsStore } from './organizationsStore.js';
import { createTeamsStore } from './teamsStore.js';
import { createProjectsStore } from './projectsStore.js';
import { createTasksStore } from './tasksStore.js';
import { createPreferencesStore } from './preferencesStore.js';

function makeEnv() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-ws-test-'));
  const orgsStore = createOrganizationsStore(path.join(dir, 'orgs.json'), { persist: false });
  const teamsStore = createTeamsStore(orgsStore, path.join(dir, 'teams.json'), { persist: false });
  const projectsStore = createProjectsStore(orgsStore, teamsStore, path.join(dir, 'projects.json'), { persist: false });
  const tasksStore = createTasksStore(orgsStore, teamsStore, projectsStore, path.join(dir, 'tasks.json'), { persist: false });
  const prefsFile = path.join(dir, 'prefs.json');
  const prefsStore = createPreferencesStore(orgsStore, teamsStore, projectsStore, tasksStore, null, {
    filePath: prefsFile,
    mediaRoot: path.join(dir, 'media'),
    persist: true,
  });
  return { dir, prefsFile, orgsStore, teamsStore, projectsStore, tasksStore, prefsStore };
}

test('user workspace preferences isolate pinned projects and recent items strictly per user', () => {
  const { prefsStore, projectsStore, tasksStore } = makeEnv();
  const orgProjects = projectsStore.listProjects({ organization: 1 }).results;
  assert.ok(orgProjects.length >= 2);
  const [p1, p2] = orgProjects;
  const orgTasks = tasksStore.listTasks({ organization: 1 }).results;
  assert.ok(orgTasks.length >= 1);

  // User 1 pins p1 and p2 and opens a task
  prefsStore.pinProject(p1.id, 1);
  prefsStore.pinProject(p2.id, 1);
  prefsStore.recordRecentWorkspaceItem({ item_type: 'project', item_id: p1.id }, 1);
  prefsStore.recordRecentWorkspaceItem({ item_type: 'task', item_id: orgTasks[0].id }, 1);

  // User 5 must NOT see User 1's pins or recent items
  const user5Ws = prefsStore.getUserWorkspace(5);
  assert.deepEqual(user5Ws.pinned_project_ids, []);
  assert.deepEqual(user5Ws.recent_projects, []);
  assert.deepEqual(user5Ws.recent_tasks, []);

  // User 1 reorders pins and unpins p1
  const reordered = prefsStore.updateUserWorkspace({ pinned_project_ids: [p2.id, p1.id] }, 1);
  assert.deepEqual(reordered.pinned_project_ids, [p2.id, p1.id]);
  const unpinned = prefsStore.unpinProject(p1.id, 1);
  assert.deepEqual(unpinned.pinned_project_ids, [p2.id]);
});

test('user workspace preferences persist to storage across store reloads and validate inputs', () => {
  const { prefsFile, orgsStore, teamsStore, projectsStore, tasksStore, prefsStore } = makeEnv();
  const [p1] = projectsStore.listProjects({ organization: 1 }).results;

  prefsStore.pinProject(p1.id, 1);
  prefsStore.updateUserWorkspace(
    {
      layout_preferences: {
        show_schedule: false,
        focus_default_tab: 'overdue',
        compact_cards: true,
      },
    },
    1
  );

  // Reload fresh store instance from same persisted file
  const reloaded = createPreferencesStore(orgsStore, teamsStore, projectsStore, tasksStore, null, {
    filePath: prefsFile,
    persist: true,
  });
  const ws = reloaded.getUserWorkspace(1);
  assert.deepEqual(ws.pinned_project_ids, [p1.id]);
  assert.equal(ws.layout_preferences.show_schedule, false);
  assert.equal(ws.layout_preferences.focus_default_tab, 'overdue');
  assert.equal(ws.layout_preferences.compact_cards, true);

  // Invalid layout options rejected
  assert.throws(
    () =>
      reloaded.updateUserWorkspace(
        { layout_preferences: { focus_default_tab: 'invalid_tab' } },
        1
      ),
    (err) => err.status === 400
  );
  assert.throws(
    () =>
      reloaded.updateUserWorkspace(
        { layout_preferences: { show_focus: 'yes' } },
        1
      ),
    (err) => err.status === 400
  );
});

test('user workspace enforces organization permissions when pinning or recording items', () => {
  const { orgsStore, projectsStore, prefsStore } = makeEnv();
  const org2 = orgsStore.createOrganization({
    name: 'Other Org',
    email: 'admin@other.example.com',
  });
  const org2Member = orgsStore.createEmployee(org2.id, {
    employee_id: 'OTH-100',
    full_name: 'Other Member',
    email: 'member@other.example.com',
    department: 'Engineering',
    role: 'employee',
    job_title: 'Engineer',
    joined_at: '2025-01-15',
  });
  const org2Project = projectsStore.createProject({
    organization: org2.id,
    name: 'Secret Org2 Project',
    project_key: 'SEC',
    status: 'active',
    priority: 'medium',
    start_date: '2025-02-01',
  });

  // Org 1 user cannot pin Org 2's project
  assert.throws(
    () => prefsStore.pinProject(org2Project.id, 1),
    (err) => err.status === 403
  );
  // Org 1 user cannot record Org 2's project as recently viewed
  assert.throws(
    () => prefsStore.recordRecentWorkspaceItem({ item_type: 'project', item_id: org2Project.id }, 1),
    (err) => err.status === 403
  );
  // Org 2 member can pin Org 2's project
  const ok = prefsStore.pinProject(org2Project.id, org2Member.id);
  assert.deepEqual(ok.pinned_project_ids, [org2Project.id]);
});
