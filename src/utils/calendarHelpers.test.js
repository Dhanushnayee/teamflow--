import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDurationMinutes,
  formatRecurrenceSummary,
  isSafeMeetingUrl,
  toFullCalendarEvent,
  validateEventDates,
} from './calendarHelpers.js';

test('isSafeMeetingUrl allows empty and http/https URLs and blocks unsafe schemes', () => {
  assert.equal(isSafeMeetingUrl(''), true);
  assert.equal(isSafeMeetingUrl('https://meet.example.com/room-1'), true);
  assert.equal(isSafeMeetingUrl('http://localhost:8000/call'), true);
  assert.equal(isSafeMeetingUrl('javascript:alert(1)'), false);
  assert.equal(isSafeMeetingUrl('data:text/html,<script>'), false);
  assert.equal(isSafeMeetingUrl('not-a-url'), false);
});

test('validateEventDates rejects end before or equal to start', () => {
  assert.equal(
    validateEventDates('2026-05-10T10:00:00Z', '2026-05-10T11:00:00Z'),
    ''
  );
  assert.match(
    validateEventDates('2026-05-10T11:00:00Z', '2026-05-10T10:00:00Z'),
    /later than start/i
  );
  assert.match(
    validateEventDates('2026-05-10T10:00:00Z', '2026-05-10T10:00:00Z'),
    /later than start/i
  );
  assert.match(validateEventDates('', '2026-05-10T10:00:00Z'), /required/i);
});

test('toFullCalendarEvent preserves metadata and locks integrated task/milestone records', () => {
  const taskItem = {
    id: 'task-42',
    source_type: 'TASK',
    source_id: 42,
    title: 'TF-42: Ship release',
    event_type: 'DEADLINE',
    status: 'SCHEDULED',
    is_overdue: true,
    start_datetime: '2026-05-01T00:00:00.000Z',
    end_datetime: '2026-05-01T23:59:59.000Z',
    all_day: true,
    link_url: '/tasks/42',
  };
  const fcTask = toFullCalendarEvent(taskItem);
  assert.equal(fcTask.editable, false);
  assert.equal(fcTask.backgroundColor, '#be123c');
  assert.equal(fcTask.extendedProps.source_type, 'TASK');
  assert.equal(fcTask.extendedProps.link_url, '/tasks/42');
  assert.equal(fcTask.extendedProps.is_overdue, true);

  const eventItem = {
    id: 7,
    occurrence_id: '7_2026-05-04',
    occurrence_date: '2026-05-04',
    is_recurring_instance: true,
    source_type: 'EVENT',
    title: 'Weekly Sync',
    event_type: 'MEETING',
    status: 'SCHEDULED',
    start_datetime: '2026-05-04T10:00:00.000Z',
    end_datetime: '2026-05-04T10:45:00.000Z',
    all_day: false,
  };
  const fcEvent = toFullCalendarEvent(eventItem);
  assert.equal(fcEvent.id, '7_2026-05-04');
  assert.equal(fcEvent.editable, true);
  assert.equal(fcEvent.extendedProps.rawId, 7);
  assert.equal(fcEvent.extendedProps.occurrence_date, '2026-05-04');
});

test('formatRecurrenceSummary and formatDurationMinutes produce readable labels', () => {
  assert.equal(formatRecurrenceSummary(null), 'Does not repeat');
  assert.equal(
    formatRecurrenceSummary({
      frequency: 'WEEKLY',
      interval: 1,
      weekdays: [0, 2],
      occurrence_limit: 6,
    }),
    'Weekly on Mon, Wed, 6 times'
  );
  assert.equal(
    formatDurationMinutes('2026-05-01T10:00:00Z', '2026-05-01T10:45:00Z'),
    '45 min'
  );
  assert.equal(
    formatDurationMinutes('2026-05-01T10:00:00Z', '2026-05-01T11:30:00Z'),
    '1h 30m'
  );
});
