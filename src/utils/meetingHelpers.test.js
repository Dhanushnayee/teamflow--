import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MEETING_TYPE_OPTIONS,
  calculateAgendaTotalMinutes,
  calculateAttendancePercentage,
  calculateMeetingDurationMinutes,
  sanitizePlainTextClient,
} from './meetingHelpers.js';

test('meetingHelpers defines all 9 meeting types', () => {
  assert.equal(MEETING_TYPE_OPTIONS.length, 9);
  const values = new Set(MEETING_TYPE_OPTIONS.map((o) => o.value));
  assert.equal(values.has('TEAM_MEETING'), true);
  assert.equal(values.has('SPRINT_PLANNING'), true);
  assert.equal(values.has('CLIENT_MEETING'), true);
});

test('sanitizePlainTextClient strips scripts, styles, and arbitrary HTML tags', () => {
  const dirty = 'Hello <script>alert("xss")</script><b>World</b><style>body{display:none}</style>!';
  assert.equal(sanitizePlainTextClient(dirty), 'Hello World!');
  assert.equal(sanitizePlainTextClient('  Plain note  '), 'Plain note');
});

test('duration and attendance calculations are accurate and handle empty input', () => {
  assert.equal(calculateAgendaTotalMinutes([{ duration_minutes: 15 }, { duration_minutes: 25 }]), 40);
  assert.equal(calculateAgendaTotalMinutes([]), 0);

  assert.equal(
    calculateMeetingDurationMinutes({
      start_datetime: '2026-12-25T10:00:00Z',
      end_datetime: '2026-12-25T11:30:00Z',
    }),
    90
  );
  assert.equal(calculateMeetingDurationMinutes(null), 0);

  assert.equal(calculateAttendancePercentage([]), 0);
  assert.equal(
    calculateAttendancePercentage([
      { attendance_status: 'ATTENDED' },
      { attendance_status: 'ABSENT' },
      { attendance_status: 'ATTENDED' },
    ]),
    66.7
  );
});
