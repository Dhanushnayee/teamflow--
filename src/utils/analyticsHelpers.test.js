import test from 'node:test';
import assert from 'node:assert/strict';

import {
  formatMetricValue,
  formatFileBytes,
  humanizeKey,
  buildQueryParams,
  ANALYTICS_TABS,
  REPORT_TYPE_OPTIONS,
} from './analyticsHelpers.js';

test('formatMetricValue formats integers, decimals, suffixes, and nullish values', () => {
  assert.equal(formatMetricValue(null), '—');
  assert.equal(formatMetricValue(undefined), '—');
  assert.equal(formatMetricValue(''), '—');
  assert.equal(formatMetricValue(0), '0');
  assert.equal(formatMetricValue(1250), '1,250');
  assert.equal(formatMetricValue(66.666, '%'), '66.7%');
  assert.equal(formatMetricValue('N/A'), 'N/A');
});

test('formatFileBytes formats bytes, KB, and MB cleanly', () => {
  assert.equal(formatFileBytes(0), '0 B');
  assert.equal(formatFileBytes(512), '512 B');
  assert.equal(formatFileBytes(2048), '2.0 KB');
  assert.equal(formatFileBytes(1024 * 1024 * 1.5), '1.50 MB');
});

test('humanizeKey converts snake_case keys to Title Case labels', () => {
  assert.equal(humanizeKey('employee_workload'), 'Employee Workload');
  assert.equal(humanizeKey('insufficient_data'), 'Insufficient Data');
  assert.equal(humanizeKey(''), '');
});

test('buildQueryParams strips empty, null, undefined, and "all" filters', () => {
  assert.deepEqual(
    buildQueryParams({
      organization: 1,
      status: 'all',
      priority: '',
      team: null,
      project: undefined,
      start: '2026-01-01',
    }),
    { organization: 1, start: '2026-01-01' }
  );
});

test('analytics navigation tabs and report type options expose expected entries', () => {
  assert.ok(ANALYTICS_TABS.some((t) => t.path === '/analytics'));
  assert.ok(ANALYTICS_TABS.some((t) => t.path === '/analytics/workload'));
  assert.ok(ANALYTICS_TABS.some((t) => t.path === '/reports'));
  assert.equal(REPORT_TYPE_OPTIONS.length, 7);
});
