export const ALLOWED_DOC_EXTENSIONS = [
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'csv',
  'txt',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'zip',
];

export const ALLOWED_DOC_ACCEPT = ALLOWED_DOC_EXTENSIONS.map((e) => `.${e}`).join(',');

export const MAX_DOC_BYTES = 10 * 1024 * 1024;

export const FILE_TYPE_FILTER_OPTIONS = [
  { value: 'all', label: 'All Types' },
  { value: 'pdf', label: 'PDF' },
  { value: 'image', label: 'Images' },
  { value: 'office', label: 'Office Docs' },
  { value: 'txt', label: 'Text' },
  { value: 'csv', label: 'CSV' },
  { value: 'zip', label: 'ZIP Archives' },
];

export const FILE_SORT_OPTIONS = [
  { value: '-updated_at', label: 'Recently Modified' },
  { value: '-created_at', label: 'Newest Uploaded' },
  { value: 'created_at', label: 'Oldest Uploaded' },
  { value: 'name', label: 'Name (A–Z)' },
  { value: '-name', label: 'Name (Z–A)' },
  { value: '-size', label: 'Size (Largest)' },
  { value: 'size', label: 'Size (Smallest)' },
];

export const FILE_PERMISSION_OPTIONS = [
  { value: 'viewer', label: 'Viewer' },
  { value: 'editor', label: 'Editor' },
  { value: 'owner', label: 'Owner' },
];

export const FILE_PERMISSION_STYLE = {
  owner: 'border-blue-200 bg-blue-50 text-blue-700',
  editor: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  viewer: 'border-slate-200 bg-slate-50 text-slate-600',
};

export const FILE_ACTIVITY_LABELS = {
  file_uploaded: 'uploaded the file',
  file_renamed: 'renamed the file',
  file_moved: 'moved the file',
  file_downloaded: 'downloaded the file',
  file_deleted: 'deleted the file',
  file_restored: 'restored an earlier version',
  version_uploaded: 'uploaded a new version',
  file_shared: 'shared the file',
  permission_updated: 'updated sharing permission',
  permission_revoked: 'revoked access',
  comment_added: 'added a comment',
};

export function isImageExtension(ext) {
  return ['png', 'jpg', 'jpeg', 'webp'].includes(String(ext || '').toLowerCase());
}

export function isPdfExtension(ext) {
  return String(ext || '').toLowerCase() === 'pdf';
}

export function isTextExtension(ext) {
  return ['txt', 'csv'].includes(String(ext || '').toLowerCase());
}

export function getFileExtension(filename) {
  const name = String(filename || '').trim();
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

export function formatBytes(bytes) {
  const num = Number(bytes || 0);
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateDocumentFileClient(file, maxBytes = MAX_DOC_BYTES) {
  if (!file) return 'Select a file to upload.';
  const ext = getFileExtension(file.name);
  if (!ALLOWED_DOC_EXTENSIONS.includes(ext)) {
    return `File format ".${ext || 'unknown'}" is not supported.`;
  }
  if (file.size <= 0) {
    return 'Selected file is empty.';
  }
  if (file.size > maxBytes) {
    return `File exceeds the ${(maxBytes / (1024 * 1024)).toFixed(1)} MB limit.`;
  }
  return '';
}

export function buildFolderTree(folders = []) {
  const byParent = new Map();
  for (const folder of folders) {
    const key = folder.parent_folder || null;
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key).push(folder);
  }
  const attach = (parentId = null) =>
    (byParent.get(parentId) || [])
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((node) => ({
        ...node,
        children: attach(node.id),
      }));
  return attach(null);
}

export function getPreviewKind(ext) {
  if (isImageExtension(ext)) return 'image';
  if (isPdfExtension(ext)) return 'pdf';
  if (isTextExtension(ext)) return 'text';
  return 'download_only';
}
