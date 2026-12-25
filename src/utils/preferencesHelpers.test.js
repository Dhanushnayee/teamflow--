import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IMPLEMENTED_LANGUAGES,
  formatDateWithPrefs,
  formatTimeWithPrefs,
  getAvailableTimezones,
  getCompletionLabel,
  getInitials,
  resolveEffectiveTheme,
  validateImageFileClient,
} from './preferencesHelpers.js';

test('only genuinely implemented languages are exposed (English only)', () => {
  assert.equal(IMPLEMENTED_LANGUAGES.length, 1);
  assert.equal(IMPLEMENTED_LANGUAGES[0].code, 'en');
  assert.equal(IMPLEMENTED_LANGUAGES[0].label, 'English');
});

test('resolveEffectiveTheme handles light, dark, and system OS preference', () => {
  assert.equal(resolveEffectiveTheme('light', true), 'light');
  assert.equal(resolveEffectiveTheme('dark', false), 'dark');
  assert.equal(resolveEffectiveTheme('system', true), 'dark');
  assert.equal(resolveEffectiveTheme('system', false), 'light');
});

test('formatDateWithPrefs and formatTimeWithPrefs honor format and timezone', () => {
  const sample = '2026-12-24T14:30:00Z';
  assert.equal(formatDateWithPrefs(sample, { date_format: 'YYYY-MM-DD', timezone: 'UTC' }), '2026-12-24');
  assert.equal(formatDateWithPrefs(sample, { date_format: 'DD/MM/YYYY', timezone: 'UTC' }), '24/12/2026');
  assert.equal(formatDateWithPrefs(sample, { date_format: 'MM/DD/YYYY', timezone: 'UTC' }), '12/24/2026');
  assert.equal(formatDateWithPrefs(sample, { date_format: 'DD MMM YYYY', timezone: 'UTC' }), '24 Dec 2026');
  assert.equal(formatTimeWithPrefs(sample, { time_format: '24h', timezone: 'UTC' }), '14:30');
  assert.match(formatTimeWithPrefs(sample, { time_format: '12h', timezone: 'UTC' }), /2:30\s*PM/i);
});

test('getAvailableTimezones returns real IANA timezones including UTC', () => {
  const zones = getAvailableTimezones();
  assert.ok(zones.includes('UTC'));
  assert.ok(zones.includes('Asia/Kolkata') || zones.includes('America/New_York'));
});

test('getInitials and getCompletionLabel behave accurately', () => {
  assert.equal(getInitials('Alex Rivera'), 'AR');
  assert.equal(getInitials('Madonna'), 'MA');
  assert.equal(getInitials(''), 'TF');
  assert.equal(getCompletionLabel(100), 'Complete');
  assert.equal(getCompletionLabel(80), 'Almost there');
  assert.equal(getCompletionLabel(55), 'In progress');
  assert.equal(getCompletionLabel(25), 'Needs attention');
});

test('validateImageFileClient validates extensions, MIME types, and 2 MB cap', () => {
  assert.equal(
    validateImageFileClient({ name: 'avatar.png', type: 'image/png', size: 1024 }),
    null
  );
  assert.match(
    validateImageFileClient({ name: 'exploit.svg', type: 'image/svg+xml', size: 1024 }) || '',
    /JPG, JPEG, PNG, and WebP/i
  );
  assert.match(
    validateImageFileClient({ name: 'huge.jpg', type: 'image/jpeg', size: 3 * 1024 * 1024 }) || '',
    /2 MB/i
  );
});
