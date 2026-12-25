import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SEARCH_CATEGORY_TABS,
  buildSearchChipList,
  cleanSearchParams,
  flattenSuggestionItems,
  splitHighlightParts,
} from './searchHelpers.js';

test('splitHighlightParts highlights case-insensitively without HTML injection', () => {
  const parts = splitHighlightParts('TeamFlow <script> Task', 'task');
  assert.deepEqual(parts, [
    { text: 'TeamFlow <script> ', match: false },
    { text: 'Task', match: true },
  ]);
  assert.deepEqual(splitHighlightParts('Plain text', ''), [
    { text: 'Plain text', match: false },
  ]);
});

test('cleanSearchParams drops empty/all values and joins arrays', () => {
  assert.deepEqual(
    cleanSearchParams({
      q: 'alpha',
      status: 'all',
      empty: '',
      none: null,
      tags: ['api', 'urgent'],
    }),
    { q: 'alpha', tags: 'api,urgent' }
  );
});

test('flattenSuggestionItems preserves category type and builds ordered list', () => {
  const flat = flattenSuggestionItems({
    projects: [{ id: 1, title: 'Portal' }],
    tasks: [{ id: 2, title: 'Fix query' }],
  });
  assert.equal(flat.length, 2);
  assert.equal(flat[0].type, 'projects');
  assert.equal(flat[1].type, 'tasks');
});

test('buildSearchChipList returns active filter chips with readable labels', () => {
  const chips = buildSearchChipList({ priority: 'high', due_from: '2026-01-01', status: 'all' });
  assert.equal(chips.length, 2);
  assert.equal(chips[0].label, 'Priority');
  assert.equal(chips[1].label, 'Due From');
});

test('SEARCH_CATEGORY_TABS contains all 8 required tabs', () => {
  assert.deepEqual(
    SEARCH_CATEGORY_TABS.map((t) => t.id),
    ['all', 'projects', 'tasks', 'teams', 'employees', 'messages', 'meetings', 'files']
  );
});
