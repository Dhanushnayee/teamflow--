import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterStructureEntries,
  formatCheckTime,
  formatJsonOutput,
  formatLatency,
  normalizeHealthResponse,
} from './healthFormatter.js';

test('normalizeHealthResponse parses a healthy API payload', () => {
  const result = normalizeHealthResponse(
    { status: 'success', message: 'TeamFlow API is running' },
    200
  );
  assert.equal(result.ok, true);
  assert.equal(result.statusCode, 200);
  assert.equal(result.status, 'success');
  assert.equal(result.message, 'TeamFlow API is running');
});

test('normalizeHealthResponse marks non-success or malformed payloads as errors', () => {
  const badPayload = normalizeHealthResponse(null, 500);
  assert.equal(badPayload.ok, false);
  assert.equal(badPayload.status, 'error');

  const errorStatus = normalizeHealthResponse(
    { status: 'error', message: 'Database unavailable' },
    503
  );
  assert.equal(errorStatus.ok, false);
  assert.equal(errorStatus.message, 'Database unavailable');
});

test('formatJsonOutput formats objects and handles empty inputs', () => {
  assert.equal(
    formatJsonOutput({ status: 'success' }),
    '{\n  "status": "success"\n}'
  );
  assert.equal(formatJsonOutput(null), 'No response payload');
});

test('formatLatency formats valid numbers and guards invalid input', () => {
  assert.equal(formatLatency(14.7), '15 ms');
  assert.equal(formatLatency(0), '0 ms');
  assert.equal(formatLatency(-1), '—');
  assert.equal(formatLatency(NaN), '—');
});

test('filterStructureEntries filters by category and search query', () => {
  const entries = [
    { path: 'src/services/api.js', category: 'frontend', layer: 'Frontend', role: 'Axios HTTP client' },
    { path: 'backend/config/settings.py', category: 'backend', layer: 'Backend', role: 'MySQL configuration' },
    { path: '.gitignore', category: 'config', layer: 'Config', role: 'Git ignore rules' },
  ];

  assert.equal(filterStructureEntries(entries, 'all').length, 3);
  assert.equal(filterStructureEntries(entries, 'backend').length, 1);
  assert.equal(filterStructureEntries(entries, 'all', 'axios').length, 1);
  assert.equal(filterStructureEntries(entries, 'config', 'axios').length, 0);
});

test('formatCheckTime returns fallback for invalid dates', () => {
  assert.equal(formatCheckTime(null), 'Not checked yet');
  assert.equal(typeof formatCheckTime(new Date('2026-12-24T12:00:00Z')), 'string');
});
