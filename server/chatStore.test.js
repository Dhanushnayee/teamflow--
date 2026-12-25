import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { createOrganizationsStore } from './organizationsStore.js';
import { createTeamsStore } from './teamsStore.js';
import { createProjectsStore } from './projectsStore.js';
import { createChatStore } from './chatStore.js';

function createTestEnv() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'teamflow-chat-test-'));
  const orgStore = createOrganizationsStore(path.join(tmpDir, 'orgs.json'), { persist: false });
  const teamsStore = createTeamsStore(orgStore, path.join(tmpDir, 'teams.json'), { persist: false });
  const projectsStore = createProjectsStore(orgStore, teamsStore, path.join(tmpDir, 'projects.json'), {
    persist: false,
  });
  const chatStore = createChatStore(orgStore, teamsStore, projectsStore, {
    filePath: path.join(tmpDir, 'chat.json'),
    uploadsDir: path.join(tmpDir, 'uploads'),
    persist: true,
  });

  // Add second org + member for cross-org tests
  const org2 = orgStore.createOrganization({ name: 'Other Corp', email: 'ops@other.test' });
  const outsider = orgStore.createEmployee(org2.id, {
    employee_id: 'OC-1',
    full_name: 'Outsider User',
    email: 'outsider@other.test',
    job_title: 'Director',
    department: 'Ops',
    role: 'organization_admin',
    joined_at: '2026-01-01',
    status: 'active',
  });

  return { tmpDir, orgStore, teamsStore, projectsStore, chatStore, org2, outsider };
}

test('direct conversation prevents duplicates within organization', () => {
  const { chatStore, tmpDir } = createTestEnv();
  try {
    const first = chatStore.createConversation(
      { conversation_type: 'DIRECT', participant_ids: [4] },
      1
    );
    const second = chatStore.createConversation(
      { conversation_type: 'DIRECT', participant_ids: [1] },
      4
    );
    assert.equal(first.conversation.id, second.conversation.id);
    assert.equal(second.created, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('group, project, and team channels work with proper associations', () => {
  const { chatStore, projectsStore, teamsStore, tmpDir } = createTestEnv();
  try {
    const group = chatStore.createConversation(
      {
        conversation_type: 'GROUP',
        name: 'Sprint Retro',
        description: 'Monthly retrospective notes',
        participant_ids: [2, 3],
      },
      1
    );
    assert.equal(group.conversation.conversation_type, 'GROUP');
    assert.equal(group.conversation.participants.length, 3);

    const project = projectsStore.getRawProjectsByOrganization(1)[0];
    const projChannel = chatStore.createConversation(
      {
        conversation_type: 'PROJECT_CHANNEL',
        name: 'alpha-sync',
        related_project: project.id,
      },
      1
    );
    assert.equal(projChannel.conversation.related_project, project.id);

    const team = teamsStore.getRawTeamsByOrganization(1)[0];
    const teamChannel = chatStore.createConversation(
      {
        conversation_type: 'TEAM_CHANNEL',
        name: 'team-updates',
        related_team: team.id,
      },
      1
    );
    assert.equal(teamChannel.conversation.related_team, team.id);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('messages enforce server-side sender, edit ownership, soft delete, and cross-org isolation', () => {
  const { chatStore, outsider, tmpDir } = createTestEnv();
  try {
    const { conversation } = chatStore.createConversation(
      { conversation_type: 'DIRECT', participant_ids: [5] },
      1
    );

    const msg = chatStore.createMessage(
      conversation.id,
      { content: 'Initial text', sender: 5 }, // forged sender must be ignored
      1
    );
    assert.equal(msg.sender, 1);

    // Non-owner cannot edit
    assert.throws(
      () => chatStore.updateMessage(msg.id, { content: 'Tampered' }, 5),
      /only edit your own/i
    );

    // Cross-org access denied
    assert.throws(
      () => chatStore.listMessages(conversation.id, {}, outsider.id),
      /Cross-organization/i
    );

    // Owner edits successfully
    const edited = chatStore.updateMessage(msg.id, { content: 'Updated text' }, 1);
    assert.equal(edited.content, 'Updated text');
    assert.ok(edited.edited_at);

    // Read receipt uniqueness
    const rr1 = chatStore.markMessageRead(msg.id, 5);
    const rr2 = chatStore.markMessageRead(msg.id, 5);
    assert.equal(rr1.receipt.id, rr2.receipt.id);

    // Soft delete
    const deleted = chatStore.deleteMessage(msg.id, 1);
    assert.equal(deleted.is_deleted, true);
    assert.equal(deleted.content, 'This message was deleted.');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('pagination and authorized search return expected slices', () => {
  const { chatStore, tmpDir } = createTestEnv();
  try {
    const { conversation } = chatStore.createConversation(
      { conversation_type: 'DIRECT', participant_ids: [6] },
      1
    );
    for (let i = 1; i <= 5; i += 1) {
      chatStore.createMessage(conversation.id, { content: `Pagination item ${i}` }, 1);
    }
    const page1 = chatStore.listMessages(conversation.id, { limit: 2 }, 1);
    assert.equal(page1.results.length, 2);
    assert.equal(page1.has_more, true);

    const oldestId = page1.results[0].id;
    const page2 = chatStore.listMessages(conversation.id, { limit: 2, before: oldestId }, 1);
    assert.equal(page2.results.length, 2);
    assert.ok(page2.results[1].id < oldestId);

    const search = chatStore.search({ q: 'Pagination item 3' }, 1);
    assert.ok(search.messages.some((m) => m.content === 'Pagination item 3'));

    // Non-participant cannot search private DM messages
    const otherSearch = chatStore.search({ q: 'Pagination item 3' }, 7);
    assert.equal(otherSearch.messages.length, 0);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('attachment validation rejects spoofed images and allows valid PNG/text files', () => {
  const { chatStore, tmpDir } = createTestEnv();
  try {
    const { conversation } = chatStore.createConversation(
      { conversation_type: 'DIRECT', participant_ids: [2] },
      1
    );
    const msg = chatStore.createMessage(conversation.id, { content: 'Attachment check' }, 1);

    // Spoofed PNG
    assert.throws(
      () =>
        chatStore.addAttachment(
          msg.id,
          {
            filename: 'spoofed.png',
            mime_type: 'image/png',
            content_base64: Buffer.from('not really a png').toString('base64'),
          },
          1
        ),
      /File contents|image/i
    );

    // Valid UTF-8 text file
    const textResult = chatStore.addAttachment(
      msg.id,
      {
        filename: 'notes.txt',
        mime_type: 'application/octet-stream',
        content_base64: Buffer.from('Hello TeamFlow chat').toString('base64'),
      },
      1
    );
    assert.equal(textResult.attachment.mime_type, 'text/plain');
    assert.equal(textResult.message.attachments.length, 1);

    // Valid minimal PNG signature
    const pngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ]);
    const pngResult = chatStore.addAttachment(
      msg.id,
      {
        filename: 'diagram.png',
        mime_type: 'application/octet-stream',
        content_base64: pngBytes.toString('base64'),
      },
      1
    );
    assert.equal(pngResult.attachment.mime_type, 'image/png');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
