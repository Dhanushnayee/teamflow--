import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFolderTree,
  formatBytes,
  getFileExtension,
  getPreviewKind,
  isImageExtension,
  isPdfExtension,
  isTextExtension,
  validateDocumentFileClient,
} from './fileHelpers.js';

test('extension and preview classification helpers handle supported formats', () => {
  assert.equal(getFileExtension('roadmap.FINAL.PDF'), 'pdf');
  assert.equal(getFileExtension('noext'), '');
  assert.equal(isImageExtension('png'), true);
  assert.equal(isImageExtension('webp'), true);
  assert.equal(isImageExtension('svg'), false);
  assert.equal(isPdfExtension('pdf'), true);
  assert.equal(isTextExtension('csv'), true);
  assert.equal(isTextExtension('txt'), true);
  assert.equal(getPreviewKind('png'), 'image');
  assert.equal(getPreviewKind('pdf'), 'pdf');
  assert.equal(getPreviewKind('csv'), 'text');
  assert.equal(getPreviewKind('docx'), 'download_only');
  assert.equal(getPreviewKind('zip'), 'download_only');
});

test('formatBytes renders B, KB, and MB accurately', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(2 * 1024 * 1024), '2.00 MB');
});

test('validateDocumentFileClient blocks dangerous, empty, and oversized files', () => {
  assert.equal(validateDocumentFileClient({ name: 'report.pdf', size: 1024 }), '');
  assert.match(validateDocumentFileClient({ name: 'payload.exe', size: 100 }), /not supported/i);
  assert.match(validateDocumentFileClient({ name: 'vector.svg', size: 100 }), /not supported/i);
  assert.match(validateDocumentFileClient({ name: 'empty.txt', size: 0 }), /empty/i);
  assert.match(validateDocumentFileClient({ name: 'huge.zip', size: 20 * 1024 * 1024 }, 5 * 1024 * 1024), /limit/i);
});

test('buildFolderTree nests subfolders sorted alphabetically', () => {
  const tree = buildFolderTree([
    { id: 2, name: 'Specs', parent_folder: null },
    { id: 1, name: 'Archive', parent_folder: null },
    { id: 3, name: 'V2', parent_folder: 2 },
    { id: 4, name: 'V1', parent_folder: 2 },
  ]);
  assert.equal(tree.length, 2);
  assert.equal(tree[0].name, 'Archive');
  assert.equal(tree[1].name, 'Specs');
  assert.deepEqual(
    tree[1].children.map((c) => c.name),
    ['V1', 'V2']
  );
});
