import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createOrganizationsStore } from './organizationsStore.js';
import { createTeamsStore } from './teamsStore.js';
import { createProjectsStore } from './projectsStore.js';
import { createTasksStore } from './tasksStore.js';
import { createNotificationsStore } from './notificationsStore.js';
import {
  createFilesStore,
  resolveConfinedPath,
  sanitizeFilename,
  validateDocumentUpload,
} from './filesStore.js';

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const VALID_PDF = Buffer.from('%PDF-1.4\n1 0 obj <<>> endobj\n%%EOF', 'utf8');
const VALID_TXT = Buffer.from('TeamFlow secure document body', 'utf8');

function createFixture(maxUploadBytes = 1024 * 1024) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'teamflow-p15-'));
  const storageDir = path.join(tmpDir, 'private_docs');
  const organizationsStore = createOrganizationsStore(path.join(tmpDir, 'orgs.json'), { persist: false });
  const teamsStore = createTeamsStore(organizationsStore, path.join(tmpDir, 'teams.json'), { persist: false });
  const projectsStore = createProjectsStore(organizationsStore, teamsStore, path.join(tmpDir, 'projects.json'), { persist: false });
  const tasksStore = createTasksStore(organizationsStore, teamsStore, projectsStore, path.join(tmpDir, 'tasks.json'), { persist: false });
  const notificationsStore = createNotificationsStore(
    organizationsStore,
    teamsStore,
    projectsStore,
    tasksStore,
    null,
    { filePath: path.join(tmpDir, 'notifications.json') }
  );
  const filesStore = createFilesStore(
    organizationsStore,
    teamsStore,
    projectsStore,
    tasksStore,
    notificationsStore,
    {
      filePath: path.join(tmpDir, 'files.json'),
      storageDir,
      maxUploadBytes,
      persist: false,
    }
  );
  const admin = organizationsStore.getRawMembershipById(1);
  const memberA = organizationsStore.getRawMembershipById(2);
  const employee = organizationsStore.getRawMembershipById(5);
  return {
    tmpDir,
    storageDir,
    organizationsStore,
    notificationsStore,
    filesStore,
    admin,
    memberA,
    employee,
  };
}

test('upload validation allows valid PNG/PDF/TXT and rejects spoofed, dangerous, and oversized files', () => {
  assert.equal(validateDocumentUpload('logo.png', VALID_PNG).extension, 'png');
  assert.equal(validateDocumentUpload('spec.pdf', VALID_PDF).extension, 'pdf');
  assert.equal(validateDocumentUpload('notes.txt', VALID_TXT).extension, 'txt');

  // Spoofed magic bytes
  assert.throws(() => validateDocumentUpload('fake.png', Buffer.from('not a png')), /valid PNG/i);
  assert.throws(() => validateDocumentUpload('fake.pdf', Buffer.from('hello world')), /valid PDF/i);

  // Dangerous extensions and double extensions
  assert.throws(() => validateDocumentUpload('script.sh', VALID_TXT), /not permitted/i);
  assert.throws(() => validateDocumentUpload('binary.exe', VALID_TXT), /not permitted/i);
  assert.throws(() => validateDocumentUpload('page.html', VALID_TXT), /not permitted/i);
  assert.throws(() => validateDocumentUpload('icon.svg', VALID_TXT), /not permitted/i);
  assert.throws(() => validateDocumentUpload('shell.php.png', VALID_PNG), /not permitted/i);

  // Size limit
  assert.throws(() => validateDocumentUpload('big.txt', Buffer.alloc(2048, 'a'), 1024), /maximum/i);
  assert.throws(() => validateDocumentUpload('empty.txt', Buffer.alloc(0)), /empty/i);
});

test('filename sanitization and path confinement block traversal attacks', () => {
  assert.equal(sanitizeFilename('../../etc/passwd.txt'), 'passwd.txt');
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'teamflow-confine-'));
  const resolved = resolveConfinedPath(tmpRoot, '../escape.txt');
  assert.ok(resolved.startsWith(path.resolve(tmpRoot) + path.sep));
  assert.equal(path.basename(resolved), 'escape.txt');
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

test('file upload deduplicates names, strips stored_filename, and stores private UUID files', () => {
  const { tmpDir, storageDir, filesStore, admin } = createFixture();
  try {
    const first = filesStore.uploadFile(
      { filename: 'Budget.txt', buffer: VALID_TXT, fields: { organization: 1 } },
      admin.id
    );
    const second = filesStore.uploadFile(
      { filename: 'Budget.txt', buffer: VALID_TXT, fields: { organization: 1 } },
      admin.id
    );
    assert.equal(first.name, 'Budget.txt');
    assert.equal(second.name, 'Budget (1).txt');
    assert.equal('stored_filename' in first, false);
    assert.ok(first.download_url.includes(`/api/files/${first.id}/download`));

    const diskFiles = fs.readdirSync(storageDir);
    assert.ok(diskFiles.some((f) => /^[0-9a-f]{32}\.txt$/.test(f)));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('folder CRUD enforces non-empty delete guard and circular move rejection', () => {
  const { tmpDir, filesStore, admin } = createFixture();
  try {
    const parent = filesStore.createFolder({ organization: 1, name: 'Engineering' }, admin.id);
    const child = filesStore.createFolder(
      { organization: 1, name: 'RFCs', parent_folder: parent.id },
      admin.id
    );
    // Circular move: parent into child
    assert.throws(
      () => filesStore.updateFolder(parent.id, { parent_folder: child.id }, admin.id),
      /Circular/i
    );
    // Non-empty delete guard
    assert.throws(() => filesStore.deleteFolder(parent.id, admin.id), /not empty/i);
    // Deleting leaf child works, then parent works
    filesStore.deleteFolder(child.id, admin.id);
    filesStore.deleteFolder(parent.id, admin.id);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('version history uploads, restores non-destructively, and emits Phase 10 notifications', () => {
  const { tmpDir, filesStore, notificationsStore, admin, employee } = createFixture();
  try {
    const uploaded = filesStore.uploadFile(
      { filename: 'Spec.txt', buffer: VALID_TXT, fields: { organization: 1 } },
      admin.id
    );
    // Share with employee as viewer -> triggers notification
    filesStore.shareFile(uploaded.id, { user: employee.id, permission: 'viewer' }, admin.id);

    const v2 = filesStore.uploadVersion(
      uploaded.id,
      { filename: 'Spec_v2.txt', buffer: Buffer.from('Version two'), changeNote: 'Added SLA' },
      admin.id
    );
    assert.equal(v2.version_number, 2);
    assert.equal('stored_filename' in v2, false);

    const versionsBefore = filesStore.listVersions(uploaded.id, admin.id).results;
    assert.equal(versionsBefore.length, 2);

    // Restore v1 creates v3 without deleting v2
    const restored = filesStore.restoreVersion(uploaded.id, versionsBefore[1].id, admin.id);
    assert.equal(restored.current_version, 3);
    const versionsAfter = filesStore.listVersions(uploaded.id, admin.id).results;
    assert.equal(versionsAfter.length, 3);

    const employeeNotifs = notificationsStore.listNotifications(
      { recipient: employee.id },
      employee.id
    );
    const notifTitles = (employeeNotifs.results || []).map((n) => n.title);
    assert.ok(notifTitles.some((t) => t.includes('File shared')));
    assert.ok(notifTitles.some((t) => t.includes('New version')));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('sharing permissions enforce RBAC, download checks, and cross-org rejection', () => {
  const { tmpDir, organizationsStore, filesStore, admin, employee } = createFixture();
  try {
    const created = filesStore.uploadFile(
      { filename: 'Private.pdf', buffer: VALID_PDF, fields: { organization: 1 } },
      admin.id
    );

    // Unshared employee cannot view or download
    assert.throws(() => filesStore.getFile(created.id, employee.id), /permission/i);
    assert.throws(() => filesStore.getFileForDownload(created.id, employee.id), /permission/i);

    // Share as viewer -> can view/download, cannot rename/upload version
    const perm = filesStore.shareFile(
      created.id,
      { user: employee.id, permission: 'viewer' },
      admin.id
    );
    assert.equal(filesStore.getFile(created.id, employee.id).my_permission, 'viewer');
    assert.ok(filesStore.getFileForDownload(created.id, employee.id).absPath);
    assert.throws(() => filesStore.updateFile(created.id, { name: 'Hacked' }, employee.id), /permission/i);
    assert.throws(
      () => filesStore.uploadVersion(created.id, { filename: 'x.pdf', buffer: VALID_PDF }, employee.id),
      /permission/i
    );

    // Upgrade to editor -> can rename
    filesStore.updatePermission(perm.id, { permission: 'editor' }, admin.id);
    const renamed = filesStore.updateFile(created.id, { name: 'Updated.pdf' }, employee.id);
    assert.equal(renamed.name, 'Updated.pdf');

    // Revoke -> blocked again
    filesStore.revokePermission(perm.id, admin.id);
    assert.throws(() => filesStore.getFile(created.id, employee.id), /permission/i);

    // Cannot revoke original owner permission
    const ownerPerm = filesStore.listPermissions(created.id, admin.id).results.find(
      (p) => p.user === admin.id && p.permission === 'owner'
    );
    assert.throws(() => filesStore.revokePermission(ownerPerm.id, admin.id), /original file owner/i);

    // Cross-org member rejected
    const otherOrg = organizationsStore.createOrganization({
      name: 'External Org',
      email: 'contact@external.local',
      industry: 'Consulting',
    });
    const otherEmp = organizationsStore.createEmployee(otherOrg.id, {
      employee_id: 'EXT-001',
      full_name: 'Outsider User',
      email: 'outsider@external.local',
      role: 'employee',
      job_title: 'Analyst',
      department: 'External',
      joined_at: '2026-01-15',
    });
    assert.throws(
      () => filesStore.shareFile(created.id, { user: otherEmp.id, permission: 'viewer' }, admin.id),
      /across organizations/i
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('comments support threaded replies, own-comment editing, and activity audit log', () => {
  const { tmpDir, filesStore, admin, employee } = createFixture();
  try {
    const file = filesStore.uploadFile(
      { filename: 'Notes.txt', buffer: VALID_TXT, fields: { organization: 1 } },
      admin.id
    );
    filesStore.shareFile(file.id, { user: employee.id, permission: 'viewer' }, admin.id);

    const rootComment = filesStore.addComment(
      file.id,
      { content: 'Looks ready for launch.' },
      employee.id
    );
    const reply = filesStore.addComment(
      file.id,
      { content: 'Agreed, shipping Friday.', parent_comment: rootComment.id },
      admin.id
    );
    assert.equal(reply.parent_comment, rootComment.id);

    // Admin cannot edit employee's comment
    assert.throws(
      () => filesStore.updateComment(rootComment.id, { content: 'Tampered' }, admin.id),
      /own comments/i
    );
    // Employee can edit own comment
    const edited = filesStore.updateComment(
      rootComment.id,
      { content: 'Updated review note.' },
      employee.id
    );
    assert.equal(edited.content, 'Updated review note.');

    const actions = filesStore.listActivity(file.id, admin.id).results.map((a) => a.action);
    assert.ok(actions.includes('file_uploaded'));
    assert.ok(actions.includes('file_shared'));
    assert.ok(actions.includes('comment_added'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
