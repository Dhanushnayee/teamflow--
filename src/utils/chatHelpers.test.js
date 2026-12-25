import assert from 'node:assert/strict';
import test from 'node:test';

import {
  formatFileSize,
  getConversationDisplayMeta,
  getInitials,
  groupConversationsByType,
  mergeMessageUnique,
  prependMessagesUnique,
  validateAttachmentClient,
} from './chatHelpers.js';

test('getInitials extracts two uppercase characters', () => {
  assert.equal(getInitials('Alex Rivera'), 'AR');
  assert.equal(getInitials('Priya'), 'PR');
  assert.equal(getInitials(''), 'TF');
});

test('mergeMessageUnique prevents duplicate messages on reconnect', () => {
  const initial = [
    { id: 1, content: 'One', created_at: '2026-12-24T10:00:00.000Z' },
    { id: 2, content: 'Two', created_at: '2026-12-24T10:01:00.000Z' },
  ];
  const merged = mergeMessageUnique(initial, {
    id: 2,
    content: 'Two (edited)',
    created_at: '2026-12-24T10:01:00.000Z',
  });
  assert.equal(merged.length, 2);
  assert.equal(merged[1].content, 'Two (edited)');

  const appended = mergeMessageUnique(merged, {
    id: 3,
    content: 'Three',
    created_at: '2026-12-24T10:02:00.000Z',
  });
  assert.equal(appended.length, 3);
});

test('prependMessagesUnique deduplicates older pages cleanly', () => {
  const existing = [{ id: 3, content: 'Three', created_at: '2026-12-24T10:02:00.000Z' }];
  const older = [
    { id: 2, content: 'Two', created_at: '2026-12-24T10:01:00.000Z' },
    { id: 3, content: 'Three', created_at: '2026-12-24T10:02:00.000Z' },
  ];
  const combined = prependMessagesUnique(existing, older);
  assert.equal(combined.length, 2);
  assert.equal(combined[0].id, 2);
});

test('getConversationDisplayMeta picks peer for direct conversations', () => {
  const dm = {
    conversation_type: 'DIRECT',
    participants: [
      { organization_membership: 1, member: { full_name: 'Alex Rivera', job_title: 'Lead' } },
      { organization_membership: 2, member: { full_name: 'Priya Nair', job_title: 'Frontend' } },
    ],
  };
  const meta = getConversationDisplayMeta(dm, 1);
  assert.equal(meta.title, 'Priya Nair');
  assert.equal(meta.isDirect, true);
});

test('groupConversationsByType segments inbox categories', () => {
  const grouped = groupConversationsByType([
    { id: 1, conversation_type: 'DIRECT' },
    { id: 2, conversation_type: 'GROUP' },
    { id: 3, conversation_type: 'PROJECT_CHANNEL' },
    { id: 4, conversation_type: 'TEAM_CHANNEL' },
  ]);
  assert.equal(grouped.direct.length, 1);
  assert.equal(grouped.groups.length, 1);
  assert.equal(grouped.projects.length, 1);
  assert.equal(grouped.teams.length, 1);
});

test('validateAttachmentClient enforces extension and size', () => {
  assert.equal(validateAttachmentClient({ name: 'report.pdf', size: 1024 }), null);
  assert.match(validateAttachmentClient({ name: 'malware.exe', size: 100 }), /not supported/i);
  assert.match(validateAttachmentClient({ name: 'huge.png', size: 6 * 1024 * 1024 }), /5 MB/i);
  assert.equal(formatFileSize(2048), '2.0 KB');
});
