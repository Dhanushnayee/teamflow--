import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { createOrganizationsStore } from './organizationsStore.js';
import { createTeamsStore } from './teamsStore.js';
import { createProjectsStore } from './projectsStore.js';
import { createTasksStore } from './tasksStore.js';
import { createCalendarStore, expandOccurrences } from './calendarStore.js';

function createEnv() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'teamflow-cal-test-'));
  const orgStore = createOrganizationsStore(path.join(tmpDir, 'orgs.json'), { persist: false });
  const teamsStore = createTeamsStore(orgStore, path.join(tmpDir, 'teams.json'), { persist: false });
  const projectsStore = createProjectsStore(orgStore, teamsStore, path.join(tmpDir, 'projects.json'), { persist: false });
  const tasksStore = createTasksStore(orgStore, teamsStore, projectsStore, path.join(tmpDir, 'tasks.json'), { persist: false });
  const calendarStore = createCalendarStore(orgStore, teamsStore, projectsStore, tasksStore, {
    filePath: path.join(tmpDir, 'cal.json'),
    persist: true,
  });

  const org2 = orgStore.createOrganization({ name: 'Beta Corp', email: 'beta@test.dev' });
  const outsider = orgStore.createEmployee(org2.id, {
    employee_id: 'BC-1',
    full_name: 'Beta Admin',
    email: 'admin@beta.test',
    job_title: 'Lead',
    department: 'Ops',
    role: 'organization_admin',
    joined_at: '2026-01-01',
    status: 'active',
  });

  return { tmpDir, calendarStore, outsider };
}

test('event validation rejects invalid dates and unsafe meeting links', () => {
  const { calendarStore, tmpDir } = createEnv();
  try {
    assert.throws(
      () =>
        calendarStore.createEvent(
          {
            title: 'Bad range',
            start_datetime: '2026-12-28T12:00:00Z',
            end_datetime: '2026-12-28T11:00:00Z',
          },
          1
        ),
      /later than start/i
    );
    assert.throws(
      () =>
        calendarStore.createEvent(
          {
            title: 'Bad URL',
            start_datetime: '2026-12-28T10:00:00Z',
            end_datetime: '2026-12-28T11:00:00Z',
            meeting_link: 'javascript:alert(1)',
          },
          1
        ),
      /http:\/\//i
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('meeting RSVP, cancel, reschedule, reminders, and cross-org isolation work', () => {
  const { calendarStore, outsider, tmpDir } = createEnv();
  try {
    const meeting = calendarStore.createEvent(
      {
        title: 'Release Sync',
        start_datetime: '2026-12-29T10:00:00Z',
        end_datetime: '2026-12-29T11:00:00Z',
        participant_ids: [2],
        reminder_type: '30_MIN',
      },
      1,
      { forceMeeting: true }
    );
    assert.equal(meeting.event_type, 'MEETING');
    assert.equal(meeting.reminders.length, 1);

    assert.throws(
      () => calendarStore.getEvent(meeting.id, outsider.id),
      /Cross-organization/i
    );

    const accepted = calendarStore.respondToMeeting(meeting.id, 'ACCEPTED', 2);
    assert.equal(accepted.invitation_status, 'ACCEPTED');

    const rescheduled = calendarStore.updateEvent(
      meeting.id,
      {
        start_datetime: '2026-12-30T14:00:00Z',
        end_datetime: '2026-12-30T15:00:00Z',
        status: 'SCHEDULED',
      },
      1
    );
    assert.equal(rescheduled.start_datetime, '2026-12-30T14:00:00.000Z');

    const cancelled = calendarStore.updateEvent(meeting.id, { status: 'CANCELLED' }, 1);
    assert.equal(cancelled.status, 'CANCELLED');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('expandOccurrences generates bounded recurring instances without duplicating records', () => {
  const event = {
    id: 99,
    start_datetime: '2026-12-01T09:00:00.000Z',
    end_datetime: '2026-12-01T09:30:00.000Z',
    recurrence_rule: {
      frequency: 'DAILY',
      interval: 2,
      weekdays: [],
      end_date: '2026-12-10',
      occurrence_limit: 5,
      excluded_dates: ['2026-12-05'],
    },
  };
  const occs = expandOccurrences(
    event,
    new Date('2026-12-01T00:00:00Z'),
    new Date('2026-12-31T23:59:59Z')
  );
  assert.equal(occs.length, 4); // Dec 1, 3, 7, 9 (Dec 5 excluded)
  assert.equal(occs[0].occurrence_date, '2026-12-01');
  assert.equal(occs[3].occurrence_date, '2026-12-09');
});
