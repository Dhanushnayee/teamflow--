import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatRelativeTime,
  isSafeActionUrl,
  mergeNotificationUnique,
} from './notificationHelpers.js';

test('isSafeActionUrl permits relative routes and http(s) URLs and rejects unsafe schemes', () => {
  assert.equal(isSafeActionUrl('/tasks/12'), true);
  assert.equal(isSafeActionUrl('https://teamflow.example.com/projects/1'), true);
  assert.equal(isSafeActionUrl('javascript:alert(1)'), false);
  assert.equal(isSafeActionUrl('//evil.example'), false);
  assert.equal(isSafeActionUrl(''), false);
});

test('mergeNotificationUnique prepends new items and deduplicates existing IDs', () => {
  const base = [{ id: 1, title: 'Old', is_read: false }];
  const mergedDup = mergeNotificationUnique(base, { id: 1, title: 'Updated', is_read: true });
  assert.equal(mergedDup.length, 1);
  assert.equal(mergedDup[0].is_read, true);

  const mergedNew = mergeNotificationUnique(mergedDup, { id: 2, title: 'Newest', is_read: false });
  assert.equal(mergedNew.length, 2);
  assert.equal(mergedNew[0].id, 2);
});

test('formatRelativeTime formats minutes, hours, and days accurately', () => {
  const now = Date.parse('2026-06-01T12:00:00Z');
  assert.equal(formatRelativeTime('2026-06-01T11:59:30Z', now), 'Just now');
  assert.equal(formatRelativeTime('2026-06-01T11:45:00Z', now), '15m ago');
  assert.equal(formatRelativeTime('2026-06-01T09:00:00Z', now), '3h ago');
  assert.equal(formatRelativeTime('2026-05-30T12:00:00Z', now), '2d ago');
});
