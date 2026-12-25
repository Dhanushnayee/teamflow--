import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createOrganizationsStore } from './organizationsStore.js';
import { createTeamsStore } from './teamsStore.js';
import { createProjectsStore } from './projectsStore.js';
import { createTasksStore } from './tasksStore.js';
import { createCalendarStore } from './calendarStore.js';
import {
  createNotificationsStore,
  validateSafeActionUrl,
} from './notificationsStore.js';

function createTempStores() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-notif-test-'));
  const orgs = createOrganizationsStore(path.join(dir, 'orgs.json'), { persist: false });
  const teams = createTeamsStore(orgs, path.join(dir, 'teams.json'), { persist: false });
  const projects = createProjectsStore(orgs, teams, path.join(dir, 'projects.json'), { persist: false });
  const tasks = createTasksStore(orgs, teams, projects, path.join(dir, 'tasks.json'), { persist: false });
  const calendar = createCalendarStore(orgs, teams, projects, tasks, {
    filePath: path.join(dir, 'calendar.json'),
    persist: true,
  });
  const notifications = createNotificationsStore(orgs, teams, projects, tasks, calendar, {
    filePath: path.join(dir, 'notifications.json'),
  });
  return { dir, orgs, notifications };
}

test('validateSafeActionUrl allows safe app paths and http(s) URLs only', () => {
  assert.equal(validateSafeActionUrl('/tasks/5'), '/tasks/5');
  assert.equal(validateSafeActionUrl('https://teamflow.example.com/x'), 'https://teamflow.example.com/x');
  assert.throws(() => validateSafeActionUrl('javascript:alert(1)'));
  assert.throws(() => validateSafeActionUrl('//evil.example/path'));
  assert.throws(() => validateSafeActionUrl('data:text/html,hi'));
});

test('notifications enforce deduplication, self-suppression, ownership, and cross-org isolation', () => {
  const { dir, orgs, notifications } = createTempStores();
  try {
    const members = orgs.getRawMembersByOrganization(1);
    const alice = members[0];
    const bob = members[1];
    const otherOrg = orgs.createOrganization({ name: 'Isolated Org', email: 'iso@test.dev' });
    const otherMember = orgs.createEmployee(otherOrg.id, {
      employee_id: 'ISO-1',
      full_name: 'Eve Outside',
      email: 'eve.outside@example.com',
      job_title: 'Admin',
      department: 'Ops',
      role: 'organization_admin',
      joined_at: '2026-01-01',
    });

    // Self-notification suppressed by default
    const self = notifications.createNotification({
      organization: 1,
      recipient: alice.id,
      sender: alice.id,
      notification_type: 'TASK_ASSIGNED',
      category: 'TASK',
      title: 'Self',
      action_url: '/tasks/1',
    });
    assert.equal(self, null);

    // Deduplicated notification
    const n1 = notifications.createNotification({
      organization: 1,
      recipient: bob.id,
      sender: alice.id,
      notification_type: 'TASK_ASSIGNED',
      category: 'TASK',
      title: 'Assigned TF-1',
      action_url: '/tasks/1',
      dedup_key: 'task_assigned:1:bob',
    });
    const n2 = notifications.createNotification({
      organization: 1,
      recipient: bob.id,
      sender: alice.id,
      notification_type: 'TASK_ASSIGNED',
      category: 'TASK',
      title: 'Assigned TF-1',
      action_url: '/tasks/1',
      dedup_key: 'task_assigned:1:bob',
    });
    assert.equal(n1.id, n2.id);

    // Alice cannot read or mark Bob's notification read
    assert.throws(() => notifications.getNotification(n1.id, alice.id), /own notifications/i);
    assert.throws(() => notifications.markRead(n1.id, alice.id), /own notifications/i);

    // Cross-org member forbidden
    assert.throws(() => notifications.getNotification(n1.id, otherMember.id), /cross-organization/i);

    // Bob marks read, archives, and clears read
    const marked = notifications.markRead(n1.id, bob.id);
    assert.equal(marked.unread_count, 0);
    notifications.archiveNotification(n1.id, bob.id);
    const archived = notifications.listNotifications({}, bob.id, { archivedOnly: true });
    assert.equal(archived.count, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('preferences, clear-read, and unified activity feed reuse existing stores', () => {
  const { dir, orgs, notifications } = createTempStores();
  try {
    const members = orgs.getRawMembersByOrganization(1);
    const alice = members[0];
    const bob = members[1];

    const updatedPrefs = notifications.updatePreferences(
      { category: 'CHAT', in_app_enabled: true, email_enabled: false },
      alice.id
    );
    const chatPref = updatedPrefs.results.find((p) => p.category === 'CHAT');
    assert.equal(chatPref.in_app_enabled, true);
    assert.equal(chatPref.email_enabled, false);

    notifications.createNotification({
      organization: 1,
      recipient: bob.id,
      sender: alice.id,
      notification_type: 'PROJECT_CREATED',
      category: 'PROJECT',
      title: 'Project ready',
      action_url: '/projects/1',
    });
    notifications.markAllRead(bob.id);
    assert.equal(notifications.getUnreadCount(bob.id).unread_count, 0);
    const cleared = notifications.clearRead(bob.id);
    assert.ok(cleared.deleted >= 1);

    const feed = notifications.buildActivityFeed({ organization: 1 }, alice.id);
    assert.ok(feed.count > 0);
    const cats = new Set(feed.results.map((r) => r.category));
    assert.ok(cats.has('PROJECT') || cats.has('TASK') || cats.has('MEETING'));
    assert.throws(
      () =>
        notifications.buildActivityFeed(
          { organization: 1, start: '2026-06-10', end: '2026-06-01' },
          alice.id
        ),
      /earlier than start/i
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
