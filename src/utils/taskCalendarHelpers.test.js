import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  formatDateKey,
  getCalendarHeading,
  getMonthGridDays,
  getVisibleDateRange,
  getWeekDays,
  groupTasksByDueDate,
  isTaskOverdueLocal,
  parseDateKey,
  shiftCalendarDate,
} from './taskCalendarHelpers.js';
import {
  buildRoleNavigation,
  getRouteAccessPolicy,
} from './navigationConfig.js';

test('Month, Week, Day, and Agenda date helpers generate accurate ranges and headings', () => {
  const anchor = new Date(2026, 11, 25); // Dec 25, 2026 (Friday)
  const monthDays = getMonthGridDays(anchor, '2026-12-25');
  assert.equal(monthDays.length % 7, 0);
  assert.ok(monthDays.length >= 28 && monthDays.length <= 42);
  assert.equal(monthDays.find((d) => d.key === '2026-12-25')?.isToday, true);
  assert.equal(monthDays.find((d) => d.key === '2026-12-25')?.inCurrentMonth, true);

  const weekDays = getWeekDays(anchor, '2026-12-25');
  assert.equal(weekDays.length, 7);
  assert.equal(weekDays[0].key, '2026-12-20'); // Sunday
  assert.equal(weekDays[6].key, '2026-12-26'); // Saturday

  assert.deepEqual(getVisibleDateRange('day', anchor), {
    start: '2026-12-25',
    end: '2026-12-25',
  });
  assert.deepEqual(getVisibleDateRange('agenda', anchor), {
    start: '2026-12-01',
    end: '2026-12-31',
  });

  assert.equal(formatDateKey(shiftCalendarDate('day', anchor, 1)), '2026-12-26');
  assert.equal(formatDateKey(shiftCalendarDate('week', anchor, -1)), '2026-12-18');
  assert.equal(formatDateKey(shiftCalendarDate('month', anchor, 1)), '2027-01-01');
  assert.ok(getCalendarHeading('agenda', anchor).includes('Agenda'));
  assert.equal(formatDateKey(parseDateKey('2026-12-25')), '2026-12-25');
});

test('groupTasksByDueDate sorts multiple tasks per date by priority and detects overdue items', () => {
  const grouped = groupTasksByDueDate([
    { id: 1, due_date: '2026-12-25', priority: 'low', status: 'todo' },
    { id: 2, due_date: '2026-12-25', priority: 'critical', status: 'in_progress' },
    { id: 3, due_date: '2026-12-25', priority: 'high', status: 'done' },
    { id: 4, due_date: null, priority: 'high', status: 'todo' },
  ]);

  assert.equal(grouped.size, 1);
  const dec25 = grouped.get('2026-12-25');
  assert.deepEqual(
    dec25.map((t) => t.id),
    [2, 3, 1]
  );

  assert.equal(isTaskOverdueLocal({ due_date: '2026-12-20', status: 'todo' }, '2026-12-25'), true);
  assert.equal(isTaskOverdueLocal({ due_date: '2026-12-20', status: 'done' }, '2026-12-25'), false);
  assert.equal(isTaskOverdueLocal({ due_date: '2026-12-25', status: 'todo' }, '2026-12-25'), false);
});

test('Task Calendar route is wired for Admin, Manager, and Employee without placeholder fallback', () => {
  const routesSrc = fs.readFileSync(path.resolve('src/routes/AppRoutes.jsx'), 'utf8');
  assert.ok(routesSrc.includes("case '/tasks/calendar':"));
  assert.ok(routesSrc.includes('TaskCalendarPage'));

  const policy = getRouteAccessPolicy('/tasks/calendar');
  assert.ok(policy);
  assert.deepEqual(policy.allowedTiers, ['admin', 'manager', 'employee']);

  for (const role of ['organization_admin', 'project_manager', 'employee']) {
    const groups = buildRoleNavigation({
      role,
      permissions: ['task.view'],
    });
    const found = groups.some((g) => g.items.some((item) => item.path === '/tasks/calendar'));
    assert.equal(found, true, `Expected /tasks/calendar in sidebar for ${role}`);
  }
});

test('Vite optimizeDeps pre-bundles jsx runtimes and lazy React libraries to avoid duplicate React hooks', () => {
  const viteConfig = fs.readFileSync(path.resolve('vite.config.ts'), 'utf8');
  for (const dep of [
    "'react'",
    "'react-dom'",
    "'react-dom/client'",
    "'react/jsx-runtime'",
    "'react/jsx-dev-runtime'",
    "'react-router-dom'",
    "'react-konva'",
    "'recharts'",
    "'@dnd-kit/core'",
    "'@fullcalendar/react'",
  ]) {
    assert.ok(viteConfig.includes(dep), `Expected ${dep} in vite.config.ts optimizeDeps.include`);
  }
});
