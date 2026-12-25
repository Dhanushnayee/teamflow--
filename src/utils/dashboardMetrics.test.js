import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DASHBOARD_ACTIVITIES,
  DASHBOARD_MEMBERS,
  DASHBOARD_PROJECTS,
  DASHBOARD_TASKS,
  PRODUCTIVITY_SERIES_BY_RANGE,
  RANGE_DELTAS,
} from '../data/dashboardData.js';
import {
  buildDashboardViewModel,
  formatShortDate,
  parseDateRangeDays,
} from './dashboardMetrics.js';

const DATASET = {
  members: DASHBOARD_MEMBERS,
  projects: DASHBOARD_PROJECTS,
  tasks: DASHBOARD_TASKS,
  activities: DASHBOARD_ACTIVITIES,
  productivityByRange: PRODUCTIVITY_SERIES_BY_RANGE,
  rangeDeltas: RANGE_DELTAS,
};

test('buildDashboardViewModel produces all 8 KPI cards and 4 chart datasets', () => {
  const vm = buildDashboardViewModel(DATASET, {
    dateRange: '30d',
    projectId: 'all',
    status: 'all',
  });

  assert.equal(vm.kpiCards.length, 8);
  assert.equal(vm.projectProgress.length, 3);
  assert.equal(vm.taskStatusSeries.length, 4);
  assert.equal(vm.productivitySeries.length, 4);
  assert.equal(vm.teamPerformanceSeries.length, DASHBOARD_MEMBERS.length);
  assert.ok(vm.recentActivities.length > 0);
  assert.ok(vm.upcomingDeadlines.length > 0);
});

test('filtering by projectId narrows KPIs, tasks, and activities accurately', () => {
  const allVm = buildDashboardViewModel(DATASET, {
    dateRange: '90d',
    projectId: 'all',
    status: 'all',
  });
  const mobileVm = buildDashboardViewModel(DATASET, {
    dateRange: '90d',
    projectId: 'proj-mobile',
    status: 'all',
  });

  const allTasksCard = allVm.kpiCards.find((c) => c.id === 'total-tasks');
  const mobileTasksCard = mobileVm.kpiCards.find((c) => c.id === 'total-tasks');
  assert.ok(mobileTasksCard.value < allTasksCard.value);
  assert.equal(mobileVm.totalVisibleProjects, 1);
  assert.ok(mobileVm.recentActivities.every((a) => a.projectId === 'proj-mobile'));
});

test('filtering by task status updates status counts and overdue flags', () => {
  const completedVm = buildDashboardViewModel(DATASET, {
    dateRange: '90d',
    projectId: 'all',
    status: 'completed',
  });

  const pendingCard = completedVm.kpiCards.find((c) => c.id === 'pending-tasks');
  const overdueCard = completedVm.kpiCards.find((c) => c.id === 'overdue-tasks');
  assert.equal(pendingCard.value, 0);
  assert.equal(overdueCard.value, 0);
});

test('upcoming deadlines prioritize overdue tasks first', () => {
  const vm = buildDashboardViewModel(DATASET, {
    dateRange: '90d',
    projectId: 'all',
    status: 'all',
  });

  assert.equal(vm.upcomingDeadlines[0].isOverdue, true);
});

test('date range and short date formatting helpers handle defaults cleanly', () => {
  assert.equal(parseDateRangeDays('7d'), 7);
  assert.equal(parseDateRangeDays('90d'), 90);
  assert.equal(parseDateRangeDays('invalid'), 30);
  assert.equal(formatShortDate('2026-12-24'), 'Dec 24');
  assert.equal(formatShortDate(''), '—');
});
