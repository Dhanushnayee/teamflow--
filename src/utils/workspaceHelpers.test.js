import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildProductivitySummary,
  categorizeFocusTasks,
  computeProjectProgressMap,
  mergeRecentUpdates,
  reorderPinnedIds,
  resolvePinnedProjects,
  resolveRecentItems,
} from './workspaceHelpers.js';

test('computeProjectProgressMap calculates progress from actual non-cancelled tasks', () => {
  const projects = [
    { id: 1, name: 'Alpha', progress_percentage: 10 },
    { id: 2, name: 'Beta', progress_percentage: 45 },
  ];
  const tasks = [
    { id: 10, project: 1, status: 'done' },
    { id: 11, project: 1, status: 'done' },
    { id: 12, project: 1, status: 'in_progress' },
    { id: 13, project: 1, status: 'cancelled' },
  ];
  const map = computeProjectProgressMap(projects, tasks);
  assert.equal(map[1].totalTasks, 3);
  assert.equal(map[1].completedTasks, 2);
  assert.equal(map[1].progress, 67);
  // Falls back to project progress when no tasks are present
  assert.equal(map[2].progress, 45);
});

test('resolvePinnedProjects preserves user saved order and reorderPinnedIds moves items safely', () => {
  const projects = [
    { id: 1, name: 'First' },
    { id: 2, name: 'Second' },
    { id: 3, name: 'Third' },
  ];
  const reordered = reorderPinnedIds([1, 2, 3], 2, 0);
  assert.deepEqual(reordered, [3, 1, 2]);
  // Out of bounds leaves array unchanged
  assert.deepEqual(reorderPinnedIds([1, 2], 0, 5), [1, 2]);

  const resolved = resolvePinnedProjects(reordered, projects, {
    1: { totalTasks: 4, completedTasks: 1, progress: 25 },
    3: { totalTasks: 2, completedTasks: 2, progress: 100 },
  });
  assert.deepEqual(resolved.map((p) => p.id), [3, 1, 2]);
  assert.equal(resolved[0].computed_progress, 100);
  assert.equal(resolved[1].computed_progress, 25);
});

test('categorizeFocusTasks buckets overdue, today, upcoming, and high-priority tasks cleanly', () => {
  const today = '2026-12-24';
  const tasks = [
    { id: 1, title: 'Past due', status: 'todo', priority: 'medium', due_date: '2026-12-20' },
    { id: 2, title: 'Due now', status: 'in_progress', priority: 'urgent', due_date: '2026-12-24' },
    { id: 3, title: 'Later high', status: 'todo', priority: 'high', due_date: '2026-12-28' },
    { id: 4, title: 'Already done', status: 'done', priority: 'urgent', due_date: '2026-12-19' },
    { id: 5, title: 'Cancelled', status: 'cancelled', priority: 'high', due_date: '2026-12-19' },
  ];
  const buckets = categorizeFocusTasks(tasks, today);
  assert.equal(buckets.activeCount, 3);
  assert.equal(buckets.completedCount, 1);
  assert.deepEqual(buckets.overdue.map((t) => t.id), [1]);
  assert.deepEqual(buckets.today.map((t) => t.id), [2]);
  assert.deepEqual(buckets.upcoming.map((t) => t.id), [3]);
  assert.deepEqual(buckets.high_priority.map((t) => t.id), [2, 3]);

  const summary = buildProductivitySummary(buckets, 2);
  assert.match(summary, /1 overdue/);
  assert.match(summary, /1 due today/);
  assert.match(summary, /2 upcoming events/);
});

test('mergeRecentUpdates combines activities, mentions, and files in descending timestamp order', () => {
  const merged = mergeRecentUpdates({
    activities: [
      { id: 1, category: 'PROJECT', description: 'Milestone completed', actor_name: 'Alex', action_url: '/projects/1', created_at: '2026-12-24T09:00:00Z' },
    ],
    notifications: [
      { id: 2, title: 'Mentioned in comment', message: 'Alex mentioned you', is_read: false, action_url: '/tasks/5', created_at: '2026-12-24T10:00:00Z' },
    ],
    files: [
      { id: 3, original_filename: 'roadmap.pdf', uploaded_by_name: 'Rohan', updated_at: '2026-12-24T08:00:00Z' },
    ],
  });
  assert.deepEqual(merged.map((m) => m.kind), ['MENTION', 'PROJECT', 'FILE']);
  assert.equal(merged[0].unread, true);
  assert.equal(merged[2].href, '/files/3');
});

test('resolveRecentItems preserves viewed order and skips missing catalog entries', () => {
  const recent = resolveRecentItems(
    [
      { id: 2, viewed_at: '2026-12-24T10:00:00Z' },
      { id: 999, viewed_at: '2026-12-24T09:30:00Z' },
      { id: 1, viewed_at: '2026-12-24T09:00:00Z' },
    ],
    [
      { id: 1, name: 'One' },
      { id: 2, name: 'Two' },
    ]
  );
  assert.deepEqual(recent.map((r) => r.id), [2, 1]);
});
