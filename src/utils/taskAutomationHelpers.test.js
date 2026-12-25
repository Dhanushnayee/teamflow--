import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTOMATION_TRIGGER_OPTIONS,
  DEPENDENCY_TYPE_OPTIONS,
  WORKFLOW_CATEGORY_OPTIONS,
  formatDurationMinutes,
  formatElapsedSeconds,
  formatRecurrenceSummary,
  formatSlaRemaining,
} from './taskAutomationHelpers.js';

test('dependency types, triggers, and workflow categories match backend contracts', () => {
  const depValues = DEPENDENCY_TYPE_OPTIONS.map((d) => d.value);
  assert.deepEqual(depValues, [
    'finish_to_start',
    'start_to_start',
    'finish_to_finish',
    'start_to_finish',
  ]);

  const triggers = AUTOMATION_TRIGGER_OPTIONS.map((t) => t.value);
  assert.deepEqual(triggers, [
    'status_changed',
    'task_assigned',
    'priority_changed',
    'due_approaching',
    'task_overdue',
  ]);

  assert.equal(
    WORKFLOW_CATEGORY_OPTIONS.some((c) => c.value === 'review'),
    true
  );
});

test('duration, elapsed timer, and SLA remaining formatters work accurately', () => {
  assert.equal(formatDurationMinutes(0), '0m');
  assert.equal(formatDurationMinutes(45), '45m');
  assert.equal(formatDurationMinutes(60), '1h');
  assert.equal(formatDurationMinutes(135), '2h 15m');

  assert.equal(formatElapsedSeconds(0), '00:00:00');
  assert.equal(formatElapsedSeconds(3665), '01:01:05');

  assert.equal(formatSlaRemaining(null), '—');
  assert.equal(formatSlaRemaining(90), '1h 30m remaining');
  assert.equal(formatSlaRemaining(-35), '35m overdue');
});

test('formatRecurrenceSummary formats human-readable schedules', () => {
  assert.equal(formatRecurrenceSummary(null), 'Not recurring');
  assert.equal(formatRecurrenceSummary({ frequency: 'daily', interval: 1 }), 'Every day');
  assert.equal(formatRecurrenceSummary({ frequency: 'daily', interval: 3 }), 'Every 3 days');
  assert.equal(
    formatRecurrenceSummary({ frequency: 'weekly', interval: 1, weekdays: ['mon', 'wed'] }),
    'Weekly on Mon, Wed'
  );
  assert.equal(
    formatRecurrenceSummary({ frequency: 'monthly', interval: 1, monthly_day: 15 }),
    'Monthly (day 15)'
  );
  assert.equal(formatRecurrenceSummary({ frequency: 'yearly', interval: 2 }), 'Every 2 years');
});
