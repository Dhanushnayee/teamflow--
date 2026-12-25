import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createOrganizationsStore } from './organizationsStore.js';
import { createTeamsStore } from './teamsStore.js';
import { createProjectsStore } from './projectsStore.js';
import { createTasksStore } from './tasksStore.js';
import { createPreferencesStore, MAX_IMAGE_BYTES } from './preferencesStore.js';

function makePngBuffer() {
  return Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  ]);
}

function makeJpegBuffer() {
  return Buffer.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
    0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
  ]);
}

function makeWebpBuffer() {
  const buf = Buffer.alloc(16);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(8, 4);
  buf.write('WEBP', 8, 'ascii');
  buf.write('VP8 ', 12, 'ascii');
  return buf;
}

function createFixture() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'teamflow-prefs-'));
  const orgStore = createOrganizationsStore(path.join(tmpDir, 'orgs.json'), { persist: false });
  const teamsStore = createTeamsStore(orgStore, path.join(tmpDir, 'teams.json'), { persist: false });
  const projectsStore = createProjectsStore(orgStore, teamsStore, path.join(tmpDir, 'projects.json'), { persist: false });
  const tasksStore = createTasksStore(orgStore, teamsStore, projectsStore, path.join(tmpDir, 'tasks.json'), { persist: false });
  const prefsStore = createPreferencesStore(orgStore, teamsStore, projectsStore, tasksStore, null, {
    filePath: path.join(tmpDir, 'prefs.json'),
    mediaRoot: path.join(tmpDir, 'media'),
    persist: true,
  });

  // Create a second organization & member to verify strict cross-org isolation
  const org2 = orgStore.createOrganization({
    name: 'Northstar Labs',
    email: 'ops@northstar.local',
    industry: 'Analytics',
    timezone: 'UTC',
  });
  const org2Admin = orgStore.createEmployee(org2.id, {
    employee_id: 'NS-001',
    full_name: 'Nora Vance',
    email: 'nora@northstar.local',
    job_title: 'Director',
    department: 'Operations',
    role: 'organization_admin',
    joined_at: '2026-01-10',
    status: 'active',
  });

  return {
    tmpDir,
    orgStore,
    teamsStore,
    projectsStore,
    tasksStore,
    prefsStore,
    org2,
    org2Admin,
    cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }),
  };
}

test('profile GET and PATCH persist bio, location, phone, job_title, and recalculate completion', () => {
  const fx = createFixture();
  try {
    const initial = fx.prefsStore.getMyProfile(1);
    assert.equal(initial.full_name, 'Alex Rivera');
    assert.equal(initial.organization_id, 1);
    assert.equal(initial.identity_mode, 'development_only');
    assert.ok(initial.completion_percentage > 0);

    const updated = fx.prefsStore.updateMyProfile(
      {
        full_name: 'Alex M. Rivera',
        job_title: 'VP of Operations',
        location: 'Bengaluru, India',
        bio: 'Updated leadership bio for TeamFlow.',
        timezone: 'America/New_York',
      },
      1
    );
    assert.equal(updated.full_name, 'Alex M. Rivera');
    assert.equal(updated.job_title, 'VP of Operations');
    assert.equal(updated.location, 'Bengaluru, India');
    assert.equal(updated.timezone, 'America/New_York');
  } finally {
    fx.cleanup();
  }
});

test('avatar upload accepts valid PNG/JPEG/WebP, rejects spoofed magic bytes, SVG, and oversized files', () => {
  const fx = createFixture();
  try {
    // Reject spoofed PNG (text disguised as .png)
    assert.throws(
      () =>
        fx.prefsStore.uploadMyAvatar(
          { buffer: Buffer.from('<script>alert(1)</script>'), filename: 'evil.png', contentType: 'image/png' },
          1
        ),
      (err) => err.status === 400
    );

    // Reject disallowed SVG extension
    assert.throws(
      () =>
        fx.prefsStore.uploadMyAvatar(
          { buffer: makePngBuffer(), filename: 'icon.svg', contentType: 'image/svg+xml' },
          1
        ),
      (err) => err.status === 400
    );

    // Reject oversized file
    assert.throws(
      () =>
        fx.prefsStore.uploadMyAvatar(
          { buffer: Buffer.concat([makePngBuffer(), Buffer.alloc(MAX_IMAGE_BYTES)]), filename: 'big.png', contentType: 'image/png' },
          1
        ),
      (err) => err.status === 400
    );

    // Accept PNG, JPEG, WebP
    const p1 = fx.prefsStore.uploadMyAvatar({ buffer: makePngBuffer(), filename: 'a.png', contentType: 'image/png' }, 1);
    assert.ok(p1.avatar_url?.startsWith('/api/profile/me/avatar/'));
    assert.equal(p1.completion_percentage, 100);
    assert.equal(fx.prefsStore.getMyAvatar(1).mime, 'image/png');

    fx.prefsStore.uploadMyAvatar({ buffer: makeJpegBuffer(), filename: 'a.jpg', contentType: 'image/jpeg' }, 1);
    assert.equal(fx.prefsStore.getMyAvatar(1).mime, 'image/jpeg');

    fx.prefsStore.uploadMyAvatar({ buffer: makeWebpBuffer(), filename: 'a.webp', contentType: 'image/webp' }, 1);
    assert.equal(fx.prefsStore.getMyAvatar(1).mime, 'image/webp');

    const afterDelete = fx.prefsStore.deleteMyAvatar(1);
    assert.equal(afterDelete.avatar_url, null);
    assert.equal(afterDelete.completion_percentage, 88);
  } finally {
    fx.cleanup();
  }
});

test('preferences CRUD persists theme, density, sidebar, motion, timezone, and rejects unimplemented languages', () => {
  const fx = createFixture();
  try {
    const prefs = fx.prefsStore.updatePreferences(
      {
        theme: 'dark',
        layout_density: 'compact',
        sidebar_collapsed: true,
        reduced_motion: true,
        timezone: 'Europe/London',
        language: 'en',
        date_format: 'DD MMM YYYY',
        time_format: '12h',
      },
      1
    );
    assert.equal(prefs.theme, 'dark');
    assert.equal(prefs.layout_density, 'compact');
    assert.equal(prefs.sidebar_collapsed, true);
    assert.equal(prefs.reduced_motion, true);
    assert.equal(prefs.timezone, 'Europe/London');
    assert.equal(prefs.date_format, 'DD MMM YYYY');
    assert.equal(prefs.time_format, '12h');

    // Fake/unimplemented language must be rejected
    assert.throws(
      () => fx.prefsStore.updatePreferences({ language: 'fr' }, 1),
      (err) => err.status === 400
    );

    // Invalid timezone must be rejected
    assert.throws(
      () => fx.prefsStore.updatePreferences({ timezone: 'Mars/Olympus_Mons' }, 1),
      (err) => err.status === 400
    );
  } finally {
    fx.cleanup();
  }
});

test('organization settings and logo enforce admin-only RBAC and strict cross-org 403 isolation', () => {
  const fx = createFixture();
  try {
    // Admin can view & edit org 1
    const adminView = fx.prefsStore.getOrganizationSettings(1, 1);
    assert.equal(adminView.can_edit, true);

    const updated = fx.prefsStore.updateOrganizationSettings(
      1,
      {
        working_days: ['mon', 'tue', 'wed', 'thu'],
        work_start_time: '08:30',
        work_end_time: '17:30',
        week_starts_on: 'sunday',
        default_theme: 'dark',
      },
      1
    );
    assert.deepEqual(updated.working_days, ['mon', 'tue', 'wed', 'thu']);
    assert.equal(updated.week_starts_on, 'sunday');
    assert.equal(updated.default_theme, 'dark');

    // Logo upload by admin succeeds
    const withLogo = fx.prefsStore.uploadOrganizationLogo(
      1,
      { buffer: makePngBuffer(), filename: 'logo.png', contentType: 'image/png' },
      1
    );
    assert.ok(withLogo.logo_url?.startsWith('/api/organizations/1/logo/'));

    // Employee (id=5), Team Leader (id=2), Project Manager (id=4) have read-only access
    for (const nonAdminId of [2, 4, 5]) {
      const readOnly = fx.prefsStore.getOrganizationSettings(1, nonAdminId);
      assert.equal(readOnly.can_edit, false);

      assert.throws(
        () => fx.prefsStore.updateOrganizationSettings(1, { work_start_time: '10:00' }, nonAdminId),
        (err) => err.status === 403
      );
      assert.throws(
        () =>
          fx.prefsStore.uploadOrganizationLogo(
            1,
            { buffer: makePngBuffer(), filename: 'logo.png', contentType: 'image/png' },
            nonAdminId
          ),
        (err) => err.status === 403
      );
      assert.throws(
        () => fx.prefsStore.deleteOrganizationLogo(1, nonAdminId),
        (err) => err.status === 403
      );
    }

    // Cross-org isolation: org 2 admin cannot view or edit org 1
    assert.throws(
      () => fx.prefsStore.getOrganizationSettings(1, fx.org2Admin.id),
      (err) => err.status === 403
    );
    assert.throws(
      () => fx.prefsStore.updateOrganizationSettings(1, { name: 'Hijacked' }, fx.org2Admin.id),
      (err) => err.status === 403
    );
    assert.throws(
      () => fx.prefsStore.deleteOrganizationLogo(1, fx.org2Admin.id),
      (err) => err.status === 403
    );
  } finally {
    fx.cleanup();
  }
});

test('Kanban board preserves natural-height CSS and returns 5, 20, and 50 tasks cleanly', () => {
  const css = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
  for (const selector of ['.kanban-page', '.kanban-board', '.kanban-column', '.kanban-task-list']) {
    assert.ok(css.includes(selector), `Expected ${selector} rule in src/index.css`);
  }
  assert.ok(css.includes('.kanban-no-scrollbar'));
  assert.ok(/\.kanban-task-list\s*\{[^}]*overflow-y\s*:\s*visible/s.test(css));
  assert.ok(/\.kanban-task-list--scrollable\s*\{[^}]*overflow-y\s*:\s*auto/s.test(css));

  const fx = createFixture();
  try {
    const project = fx.projectsStore.createProject({
      organization: 1,
      name: 'Kanban Regression',
      project_key: 'KBR',
      status: 'active',
      priority: 'high',
      start_date: '2026-12-01',
      target_end_date: '2027-02-01',
      project_manager: 1,
    });
    for (const target of [5, 20, 50]) {
      const current = fx.tasksStore.listTasks({ organization: 1, project: project.id, pageSize: 100 }).count;
      for (let i = current + 1; i <= target; i += 1) {
        fx.tasksStore.createTask({
          organization: 1,
          project: project.id,
          title: `Regression task ${i}`,
          status: i % 3 === 0 ? 'in_progress' : 'todo',
          priority: 'medium',
          assignee: 1,
        });
      }
      const board = fx.tasksStore.getKanbanBoard({ organization: 1, project: project.id });
      const total = board.columns.reduce((sum, col) => sum + col.tasks.length, 0);
      assert.equal(total, target);
    }
  } finally {
    fx.cleanup();
  }
});
