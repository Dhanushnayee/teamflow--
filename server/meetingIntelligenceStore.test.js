import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { createOrganizationsStore } from './organizationsStore.js';
import { createTeamsStore } from './teamsStore.js';
import { createProjectsStore } from './projectsStore.js';
import { createTasksStore } from './tasksStore.js';
import { createCalendarStore } from './calendarStore.js';
import { createNotificationsStore } from './notificationsStore.js';
import { createChatStore } from './chatStore.js';
import {
  createMeetingIntelligenceStore,
  escapeCsvCell,
  sanitizeRichText,
} from './meetingIntelligenceStore.js';

function createEnv() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'teamflow-p16-'));
  const orgStore = createOrganizationsStore(path.join(tmpDir, 'orgs.json'), { persist: false });
  const teamsStore = createTeamsStore(orgStore, path.join(tmpDir, 'teams.json'), { persist: false });
  const projectsStore = createProjectsStore(orgStore, teamsStore, path.join(tmpDir, 'projects.json'), { persist: false });
  const tasksStore = createTasksStore(orgStore, teamsStore, projectsStore, path.join(tmpDir, 'tasks.json'), { persist: false });
  const calendarStore = createCalendarStore(orgStore, teamsStore, projectsStore, tasksStore, {
    filePath: path.join(tmpDir, 'cal.json'),
    persist: false,
  });
  const notificationsStore = createNotificationsStore(
    orgStore,
    teamsStore,
    projectsStore,
    tasksStore,
    null,
    { filePath: path.join(tmpDir, 'notifs.json') }
  );
  const chatStore = createChatStore(orgStore, teamsStore, projectsStore, {
    filePath: path.join(tmpDir, 'chat.json'),
    uploadsDir: path.join(tmpDir, 'chat_uploads'),
    persist: false,
  });
  const store = createMeetingIntelligenceStore(
    orgStore,
    teamsStore,
    projectsStore,
    tasksStore,
    calendarStore,
    notificationsStore,
    null,
    { filePath: path.join(tmpDir, 'mi.json'), persist: false }
  );

  const org2 = orgStore.createOrganization({ name: 'Other Org', email: 'other@test.dev' });
  const outsider = orgStore.createEmployee(org2.id, {
    employee_id: 'OO-1',
    full_name: 'Other Admin',
    email: 'admin@other.test',
    job_title: 'Director',
    department: 'Ops',
    role: 'organization_admin',
    joined_at: '2026-01-01',
    status: 'active',
  });
  const firstMeeting = calendarStore.listRawEvents(1).find((e) => e.event_type === 'MEETING');

  return {
    tmpDir,
    orgStore,
    tasksStore,
    calendarStore,
    notificationsStore,
    chatStore,
    store,
    outsider,
    firstMeeting,
  };
}

test('sanitizeRichText strips HTML/scripts and escapeCsvCell blocks formula injection', () => {
  assert.equal(sanitizeRichText('<script>evil()</script><p>Safe text</p>'), 'Safe text');
  assert.equal(escapeCsvCell('=CMD|"/C calc"!A0'), '"\'=CMD|""/C calc""!A0"');
  assert.equal(escapeCsvCell('+SUM(1,2)'), '"\'+SUM(1,2)"');
  assert.equal(escapeCsvCell('Normal'), '"Normal"');
});

test('meeting metadata updates and blocks cross-organization access', () => {
  const { tmpDir, store, firstMeeting, outsider } = createEnv();
  try {
    const updated = store.updateMetadata(firstMeeting.id, { meeting_type: 'RETROSPECTIVE' }, 1);
    assert.equal(updated.meeting_type, 'RETROSPECTIVE');

    assert.throws(() => store.getMetadata(firstMeeting.id, outsider.id), /Cross-organization/);
    assert.throws(() => store.updateMetadata(firstMeeting.id, { meeting_type: 'INVALID' }, 1), /Unsupported/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('agenda builder CRUD tracks total duration and exceeds-meeting-duration warning', () => {
  const { tmpDir, store, firstMeeting } = createEnv();
  try {
    const item = store.addAgendaItem(
      firstMeeting.id,
      { title: 'Deep architecture review', duration_minutes: 120, presenter: 1 },
      1
    );
    assert.equal(item.title, 'Deep architecture review');

    const listed = store.listAgenda(firstMeeting.id, 1);
    assert.equal(listed.total_duration_minutes >= 120, true);
    assert.equal(listed.exceeds_meeting_duration, true);

    const updated = store.updateAgendaItem(item.id, { status: 'COMPLETED', duration_minutes: 20 }, 1);
    assert.equal(updated.status, 'COMPLETED');
    assert.equal(updated.duration_minutes, 20);

    store.deleteAgendaItem(item.id, 1);
    const after = store.listAgenda(firstMeeting.id, 1);
    assert.equal(after.results.some((i) => i.id === item.id), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('meeting minutes strip HTML on save and publish emits participant notification', () => {
  const { tmpDir, store, firstMeeting, notificationsStore } = createEnv();
  try {
    const draft = store.createMinutes(
      firstMeeting.id,
      {
        summary: '<script>alert(1)</script><b>Quarterly Alignment</b>',
        risks_and_blockers: '<div>Dependency delay</div>',
      },
      1
    );
    assert.equal(draft.status, 'DRAFT');
    assert.equal(draft.summary, 'Quarterly Alignment');
    assert.equal(draft.risks_and_blockers, 'Dependency delay');

    const published = store.publishMinutes(draft.id, 1);
    assert.equal(published.status, 'PUBLISHED');
    assert.ok(published.published_at);

    const notifs = notificationsStore.listNotifications({}, 2);
    assert.equal(
      (notifs.results || []).some((n) => n.notification_type === 'MINUTES_PUBLISHED'),
      true
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('decision register enforces RBAC for approve/reject and preserves history', () => {
  const { tmpDir, store, firstMeeting } = createEnv();
  try {
    const created = store.createDecision(
      {
        organization: 1,
        meeting: firstMeeting.id,
        title: 'Adopt weekly release train',
        owner: 2,
      },
      5 // regular employee can propose
    );
    assert.equal(created.status, 'PROPOSED');

    // Regular employee (id 5) cannot approve
    assert.throws(
      () => store.transitionDecision(created.id, 'APPROVED', 5),
      /Only admins, project managers, or team leads/
    );

    // Admin (id 1) can approve
    const approved = store.transitionDecision(created.id, 'APPROVED', 1);
    assert.equal(approved.status, 'APPROVED');
    assert.equal(approved.history.length, 2);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('action item converts to real Task with idempotency guard against duplicates', () => {
  const { tmpDir, store, firstMeeting } = createEnv();
  try {
    const action = store.createActionItem(
      firstMeeting.id,
      {
        title: 'Audit notification dedup keys',
        assigned_to: 2,
        priority: 'HIGH',
        due_date: '2026-12-30',
      },
      1
    );

    const first = store.createTaskFromActionItem(action.id, 1);
    assert.equal(first.created, true);
    assert.ok(first.task?.id);
    assert.equal(first.action_item.linked_task, first.task.id);

    // Second attempt must NOT create a duplicate task
    const second = store.createTaskFromActionItem(action.id, 1);
    assert.equal(second.created, false);
    assert.equal(second.action_item.linked_task, first.task.id);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('attendance tracking computes percentage and exports formula-safe CSV', () => {
  const { tmpDir, store, calendarStore, firstMeeting } = createEnv();
  try {
    const parts = calendarStore.getRawParticipantsByEvent(firstMeeting.id);
    assert.ok(parts.length > 0);
    const updated = store.updateAttendance(
      firstMeeting.id,
      {
        participant_id: parts[0].id,
        attendance_status: 'ATTENDED',
        notes: '=HYPERLINK("http://evil")',
      },
      1
    );
    assert.equal(updated.attended_count, 1);
    assert.ok(updated.attendance_percentage > 0);

    const csv = store.exportAttendanceCsv(firstMeeting.id, 1);
    assert.equal(csv.includes('"\'=HYPERLINK(""http://evil"")"'), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('analytics returns real metrics computed from store records', () => {
  const { tmpDir, store } = createEnv();
  try {
    const analytics = store.getAnalytics({ organization: 1 }, 1);
    assert.equal(typeof analytics.total_meetings, 'number');
    assert.ok(analytics.total_meetings >= 1);
    assert.ok(Array.isArray(analytics.meetings_by_type));
    assert.ok(Array.isArray(analytics.meetings_by_team));
    assert.ok(Array.isArray(analytics.meetings_by_project));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('chat discussions support topic tags, threaded replies, and pinning', () => {
  const { tmpDir, chatStore } = createEnv();
  try {
    const { conversation } = chatStore.createConversation(
      { conversation_type: 'TEAM_CHANNEL', name: 'Platform Sync', organization: 1, related_team: 1 },
      1
    );
    const root = chatStore.createMessage(
      conversation.id,
      { content: 'Kickoff thread', topic: 'release' },
      1
    );
    const reply = chatStore.createMessage(
      conversation.id,
      { content: 'Confirmed on my end', parent_message: root.id },
      1
    );
    assert.equal(reply.parent_message, root.id);

    const pinned = chatStore.togglePinMessage(root.id, 1);
    assert.equal(pinned.is_pinned, true);

    const threads = chatStore.listThreads(conversation.id, { topic: 'release', pinned: '1' }, 1);
    assert.equal(threads.results.length, 1);
    assert.equal(threads.results[0].id, root.id);
    assert.equal(threads.results[0].reply_count, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
