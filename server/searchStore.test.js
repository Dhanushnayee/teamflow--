import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createOrganizationsStore } from './organizationsStore.js';
import { createTeamsStore } from './teamsStore.js';
import { createProjectsStore } from './projectsStore.js';
import { createTasksStore } from './tasksStore.js';
import { createChatStore } from './chatStore.js';
import { createCalendarStore } from './calendarStore.js';
import { createNotificationsStore } from './notificationsStore.js';
import { createSearchStore, validateSavedFilters } from './searchStore.js';

function createTempSearchEnv() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-search-test-'));
  const orgs = createOrganizationsStore(path.join(dir, 'orgs.json'), { persist: false });
  const teams = createTeamsStore(orgs, path.join(dir, 'teams.json'), { persist: false });
  const projects = createProjectsStore(orgs, teams, path.join(dir, 'projects.json'), { persist: false });
  const tasks = createTasksStore(orgs, teams, projects, path.join(dir, 'tasks.json'), { persist: false });
  const chat = createChatStore(orgs, teams, projects, {
    filePath: path.join(dir, 'chat.json'),
    uploadsDir: path.join(dir, 'chat_uploads'),
    persist: true,
  });
  const calendar = createCalendarStore(orgs, teams, projects, tasks, {
    filePath: path.join(dir, 'calendar.json'),
    persist: true,
  });
  const notifications = createNotificationsStore(orgs, teams, projects, tasks, calendar, {
    filePath: path.join(dir, 'notifications.json'),
  });
  const search = createSearchStore(orgs, teams, projects, tasks, chat, calendar, notifications, {
    filePath: path.join(dir, 'search.json'),
    persist: true,
  });
  return { dir, orgs, teams, projects, tasks, chat, calendar, notifications, search };
}

test('global search, suggestions, and combined advanced filters return real data', () => {
  const { dir, orgs, projects, tasks, search } = createTempSearchEnv();
  try {
    const members = orgs.getRawMembersByOrganization(1);
    const admin = members.find((m) => m.role === 'organization_admin') || members[0];
    const project = projects.getRawProjectsByOrganization(1)[0];

    tasks.createTask(
      {
        organization: 1,
        project: project.id,
        title: 'Critical Overdue Search Target',
        assignee: admin.id,
        priority: 'high',
        status: 'in_progress',
        due_date: '2020-01-10',
      },
      admin.id
    );

    const globalRes = search.globalSearch({ organization: 1, q: 'Critical Overdue' }, admin.id);
    assert.ok(globalRes.total_count >= 1);
    assert.ok(globalRes.categories.tasks.count >= 1);

    const sugg = search.getSuggestions({ organization: 1, q: 'Critical Overdue' }, admin.id);
    assert.ok(sugg.suggestions.tasks.length >= 1);
    assert.ok(Array.isArray(sugg.recent_searches));

    const combined = search.searchCategory(
      'tasks',
      {
        organization: 1,
        project: project.id,
        assignee: admin.id,
        priority: 'high',
        overdue: 'true',
      },
      admin.id
    );
    assert.ok(combined.results.some((t) => t.title === 'Critical Overdue Search Target'));

    const projSorted = search.searchCategory(
      'projects',
      { organization: 1, sort_by: 'progress', sort_order: 'desc' },
      admin.id
    );
    assert.ok(projSorted.count >= 1);

    const empRes = search.searchCategory('employees', { organization: 1 }, admin.id);
    assert.ok(empRes.count >= 1);

    const teamRes = search.searchCategory('teams', { organization: 1 }, admin.id);
    assert.ok(teamRes.count >= 1);

    const meetRes = search.searchCategory('meetings', { organization: 1 }, admin.id);
    assert.ok(Array.isArray(meetRes.results));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('search enforces cross-org isolation, private message privacy, and employee ID masking', () => {
  const { dir, orgs, chat, search } = createTempSearchEnv();
  try {
    const members = orgs.getRawMembersByOrganization(1);
    const alice = members.find((m) => m.role === 'organization_admin') || members[0];
    const bob = members.find((m) => m.id !== alice.id) || alice;
    const carol = orgs.createEmployee(1, {
      employee_id: 'EMP-CAROL',
      full_name: 'Carol Private',
      email: 'carol.private@example.com',
      job_title: 'Engineer',
      department: 'Engineering',
      role: 'employee',
      joined_at: '2026-01-01',
    });

    const dm = chat.createConversation(
      {
        organization: 1,
        conversation_type: 'DIRECT',
        participant_ids: [bob.id],
      },
      alice.id
    );
    chat.createMessage(dm.conversation.id, { content: 'UltraSecretRoadmapToken123' }, alice.id);

    // Participant sees the message
    const aliceMsg = search.searchCategory(
      'messages',
      { organization: 1, q: 'UltraSecretRoadmapToken123' },
      alice.id
    );
    assert.equal(aliceMsg.count, 1);

    // Non-participant Carol MUST NOT see the private message
    const carolMsg = search.searchCategory(
      'messages',
      { organization: 1, q: 'UltraSecretRoadmapToken123' },
      carol.id
    );
    assert.equal(carolMsg.count, 0);

    // Regular employee Carol must not see Alice's employee_id
    const carolEmpSearch = search.searchCategory(
      'employees',
      { organization: 1, q: alice.full_name },
      carol.id
    );
    const foundAlice = carolEmpSearch.results.find((e) => e.id === alice.id);
    assert.equal(foundAlice?.employee_id, null);

    // Cross-org outsider forbidden
    const otherOrg = orgs.createOrganization({ name: 'Other Search Org', email: 'iso@s.dev' });
    const outsider = orgs.createEmployee(otherOrg.id, {
      employee_id: 'OUT-1',
      full_name: 'Outsider',
      email: 'out@s.dev',
      job_title: 'Admin',
      department: 'Ops',
      role: 'organization_admin',
      joined_at: '2026-01-01',
    });
    assert.throws(
      () => search.globalSearch({ organization: 1, q: 'Portal' }, outsider.id),
      (err) => err.status === 403
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('saved searches enforce filter validation, sharing RBAC, ownership, and history privacy', () => {
  const { dir, orgs, search } = createTempSearchEnv();
  try {
    const admin = orgs.getRawMembersByOrganization(1)[0];
    const regular = orgs.createEmployee(1, {
      employee_id: 'REG-9',
      full_name: 'Regular Searcher',
      email: 'reg.search@example.com',
      job_title: 'Developer',
      department: 'Engineering',
      role: 'employee',
      joined_at: '2026-02-01',
    });

    assert.throws(() => validateSavedFilters('tasks', { injected_field: 'x' }), (err) => err.status === 400);
    assert.throws(
      () => validateSavedFilters('tasks', { priority: { op: 'raw_sql', value: 'high' } }),
      (err) => err.status === 400
    );

    assert.throws(
      () =>
        search.createSavedSearch(
          { organization: 1, name: 'Bad Share', search_type: 'tasks', is_shared: true },
          regular.id
        ),
      (err) => err.status === 403
    );

    const priv = search.createSavedSearch(
      {
        organization: 1,
        name: 'Admin Private Tasks',
        search_type: 'tasks',
        query: '',
        filters: { priority: 'high' },
        is_shared: false,
      },
      admin.id
    );
    assert.throws(() => search.getSavedSearch(priv.id, regular.id), (err) => err.status === 403);
    assert.throws(() => search.deleteSavedSearch(priv.id, regular.id), (err) => err.status === 403);

    const ran = search.runSavedSearch(priv.id, admin.id);
    assert.equal(ran.saved_search.id, priv.id);
    assert.ok(Array.isArray(ran.data.results));

    // History privacy + dedup + clear
    search.globalSearch({ organization: 1, q: 'Dashboard' }, admin.id);
    search.globalSearch({ organization: 1, q: 'Dashboard' }, admin.id);
    const adminHist = search.listHistory({ organization: 1 }, admin.id);
    assert.equal(adminHist.count, 1);

    const regHist = search.listHistory({ organization: 1 }, regular.id);
    assert.equal(regHist.count, 0);
    assert.throws(
      () => search.deleteHistoryItem(adminHist.results[0].id, regular.id),
      (err) => err.status === 403
    );

    const cleared = search.clearHistory({ organization: 1 }, admin.id);
    assert.equal(cleared.deleted, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Kanban regression: natural height scales cleanly for 5, 20, and 50 tasks after Phase 12', () => {
  const { dir, orgs, projects, tasks } = createTempSearchEnv();
  try {
    const admin = orgs.getRawMembersByOrganization(1)[0];
    const project = projects.getRawProjectsByOrganization(1)[0];
    const existingTodo = tasks
      .getKanbanBoard({ organization: 1, project: project.id })
      .columns.find((c) => c.status === 'todo').count;

    let added = 0;
    for (const target of [5, 20, 50]) {
      while (existingTodo + added < target) {
        added += 1;
        tasks.createTask(
          {
            organization: 1,
            project: project.id,
            title: `Phase12 Kanban Task ${added}`,
            status: 'todo',
            priority: 'medium',
          },
          admin.id
        );
      }
      const board = tasks.getKanbanBoard({ organization: 1, project: project.id });
      const todoCol = board.columns.find((c) => c.status === 'todo');
      assert.equal(todoCol.count, target);
      assert.equal(todoCol.tasks.length, target);
    }

    const css = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
    const colJsx = fs.readFileSync(path.resolve('src/components/tasks/KanbanColumn.jsx'), 'utf8');
    const kanbanCss = css.slice(css.indexOf('.kanban-board'));
    assert.ok(kanbanCss.includes('overflow-x: auto'));
    assert.ok(kanbanCss.includes('overflow-y: auto'));
    assert.ok(css.includes('.kanban-no-scrollbar'));
    assert.ok(colJsx.includes('kanban-no-scrollbar'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
