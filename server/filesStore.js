import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApiError } from './organizationsStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_DATA_FILE = path.resolve(__dirname, '..', 'data', 'files.store.json');
const DEFAULT_STORAGE_DIR = path.resolve(__dirname, '..', 'data', 'private_documents');

export const MAX_DOCUMENT_BYTES = Number(
  process.env.FILES_MAX_UPLOAD_BYTES || 10 * 1024 * 1024
);

export const ALLOWED_EXTENSIONS = new Set([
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
]);

export const DANGEROUS_EXTENSIONS = new Set([
  'exe',
  'sh',
  'bat',
  'cmd',
  'msi',
  'dll',
  'js',
  'mjs',
  'cjs',
  'php',
  'py',
  'rb',
  'pl',
  'html',
  'htm',
  'svg',
  'xml',
  'jar',
  'ps1',
  'vbs',
]);

export const EXTENSION_MIME_MAP = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  csv: 'text/csv',
  txt: 'text/plain',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  zip: 'application/zip',
};

const ZIP_EXTS = new Set(['zip', 'docx', 'xlsx', 'pptx']);
const OLE2_EXTS = new Set(['doc', 'xls', 'ppt']);
const INLINE_PREVIEW_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'pdf', 'txt', 'csv']);

export function sanitizeFilename(rawName) {
  const base = path.basename(String(rawName || '').replace(/\\/g, '/')).trim();
  // Strip control characters
  const cleaned = base.replace(/[\x00-\x1f\x7f]+/g, '');
  if (!cleaned || cleaned === '.' || cleaned === '..') {
    throw new ApiError(400, 'Invalid filename.');
  }
  return cleaned.slice(0, 200);
}

export function validateDocumentUpload(filename, buffer, maxBytes = MAX_DOCUMENT_BYTES) {
  const cleanName = sanitizeFilename(filename);
  const parts = cleanName.split('.').map((p) => p.toLowerCase()).filter(Boolean);
  if (parts.length < 2) {
    throw new ApiError(400, 'Uploaded file must include a supported file extension.');
  }
  const ext = parts[parts.length - 1];
  if (DANGEROUS_EXTENSIONS.has(ext) || parts.slice(0, -1).some((p) => DANGEROUS_EXTENSIONS.has(p))) {
    throw new ApiError(400, 'Executable or script files are not permitted.');
  }
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new ApiError(400, `File format '.${ext}' is not supported.`);
  }
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new ApiError(400, 'Uploaded file is empty.');
  }
  if (buffer.length > maxBytes) {
    const mb = (maxBytes / (1024 * 1024)).toFixed(1);
    throw new ApiError(400, `File exceeds the maximum allowed upload size of ${mb} MB.`);
  }

  const head = buffer.subarray(0, 4096);
  if (ext === 'png') {
    const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (head.length < 8 || !head.subarray(0, 8).equals(sig)) {
      throw new ApiError(400, 'File content does not match a valid PNG image.');
    }
  } else if (ext === 'jpg' || ext === 'jpeg') {
    if (head.length < 3 || head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff) {
      throw new ApiError(400, 'File content does not match a valid JPEG image.');
    }
  } else if (ext === 'webp') {
    if (
      head.length < 12 ||
      head.subarray(0, 4).toString('ascii') !== 'RIFF' ||
      head.subarray(8, 12).toString('ascii') !== 'WEBP'
    ) {
      throw new ApiError(400, 'File content does not match a valid WEBP image.');
    }
  } else if (ext === 'pdf') {
    if (head.subarray(0, 5).toString('ascii') !== '%PDF-') {
      throw new ApiError(400, 'File content does not match a valid PDF document.');
    }
  } else if (ZIP_EXTS.has(ext)) {
    const validZip =
      head.length >= 4 &&
      head[0] === 0x50 &&
      head[1] === 0x4b &&
      ((head[2] === 0x03 && head[3] === 0x04) ||
        (head[2] === 0x05 && head[3] === 0x06) ||
        (head[2] === 0x07 && head[3] === 0x08));
    if (!validZip) {
      throw new ApiError(400, `File content does not match a valid .${ext.toUpperCase()} file.`);
    }
  } else if (OLE2_EXTS.has(ext)) {
    const oleSig = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    if (head.length < 8 || !head.subarray(0, 8).equals(oleSig)) {
      throw new ApiError(400, `File content does not match a valid .${ext.toUpperCase()} document.`);
    }
  } else if (ext === 'txt' || ext === 'csv') {
    if (head.includes(0x00)) {
      throw new ApiError(400, 'Text or CSV file appears to contain binary content.');
    }
  }

  return {
    cleanName,
    extension: ext,
    mimeType: EXTENSION_MIME_MAP[ext],
    size: buffer.length,
  };
}

export function resolveConfinedPath(baseDir, storedFilename) {
  const base = path.resolve(baseDir);
  const safeLeaf = path.basename(String(storedFilename || ''));
  if (!safeLeaf || safeLeaf === '.' || safeLeaf === '..') {
    throw new ApiError(400, 'Invalid storage filename.');
  }
  const target = path.resolve(base, safeLeaf);
  if (!target.startsWith(base + path.sep)) {
    throw new ApiError(400, 'Invalid storage path.');
  }
  return target;
}

function makeSeedState(storageDir) {
  const now = new Date().toISOString();
  fs.mkdirSync(storageDir, { recursive: true });

  const guideText = [
    'TeamFlow Workspace Operating Handbook',
    '=====================================',
    '',
    '1. Organize files into project and team folders.',
    '2. Upload new versions instead of overwriting historical records.',
    '3. Restrict sharing permissions to the minimum required role (Viewer/Editor/Owner).',
    '4. Review file activity logs for downloads, edits, and version restores.',
  ].join('\n');
  const guideStored = 'seed_handbook_v1.txt';
  fs.writeFileSync(path.join(storageDir, guideStored), guideText, 'utf8');

  const csvText = [
    'milestone,owner,target_quarter,status',
    'Architecture Sign-off,Alex Rivera,Q1,Completed',
    'API Security Audit,Marcus Chen,Q1,In Progress',
    'Design System Refresh,Elena Brooks,Q2,Planned',
  ].join('\n');
  const csvStored = 'seed_roadmap_v1.csv';
  fs.writeFileSync(path.join(storageDir, csvStored), csvText, 'utf8');

  const pdfBytes = Buffer.from(
    `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj
4 0 obj << /Length 68 >> stream
BT /F1 18 Tf 72 700 Td (TeamFlow Security & Release Checklist) Tj ET
endstream endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
xref
0 6
0000000000 65535 f 
0000000010 00000 n 
0000000060 00000 n 
0000000117 00000 n 
0000000241 00000 n 
0000000359 00000 n 
trailer << /Size 6 /Root 1 0 R >>
startxref
429
%%EOF`,
    'utf8'
  );
  const pdfStored = 'seed_release_checklist_v1.pdf';
  fs.writeFileSync(path.join(storageDir, pdfStored), pdfBytes);

  return {
    nextFolderId: 4,
    nextFileId: 4,
    nextVersionId: 4,
    nextPermissionId: 6,
    nextCommentId: 2,
    nextActivityId: 4,
    folders: [
      {
        id: 1,
        organization: 1,
        parent_folder: null,
        name: 'Company Handbook',
        description: 'Organization policies, onboarding guides, and operating playbooks.',
        visibility: 'organization',
        related_project: null,
        related_team: null,
        created_by: 1,
        created_at: now,
        updated_at: now,
      },
      {
        id: 2,
        organization: 1,
        parent_folder: null,
        name: 'Product Specs',
        description: 'Roadmap exports, architecture briefs, and delivery checklists.',
        visibility: 'project',
        related_project: 1,
        related_team: 1,
        created_by: 1,
        created_at: now,
        updated_at: now,
      },
      {
        id: 3,
        organization: 1,
        parent_folder: 2,
        name: 'Release Checklists',
        description: 'QA sign-offs and deployment readiness documents.',
        visibility: 'project',
        related_project: 1,
        related_team: 1,
        created_by: 2,
        created_at: now,
        updated_at: now,
      },
    ],
    files: [
      {
        id: 1,
        organization: 1,
        folder: 1,
        name: 'Operating Handbook',
        original_filename: 'Operating_Handbook.txt',
        stored_filename: guideStored,
        extension: 'txt',
        mime_type: 'text/plain',
        size: Buffer.byteLength(guideText, 'utf8'),
        current_version: 1,
        uploaded_by: 1,
        related_project: null,
        related_team: null,
        related_task: null,
        related_conversation_id: null,
        related_meeting_id: null,
        status: 'active',
        created_at: now,
        updated_at: now,
      },
      {
        id: 2,
        organization: 1,
        folder: 2,
        name: 'Q1–Q2 Delivery Roadmap',
        original_filename: 'Delivery_Roadmap.csv',
        stored_filename: csvStored,
        extension: 'csv',
        mime_type: 'text/csv',
        size: Buffer.byteLength(csvText, 'utf8'),
        current_version: 1,
        uploaded_by: 2,
        related_project: 1,
        related_team: 1,
        related_task: null,
        related_conversation_id: null,
        related_meeting_id: null,
        status: 'active',
        created_at: now,
        updated_at: now,
      },
      {
        id: 3,
        organization: 1,
        folder: 3,
        name: 'Security & Release Checklist',
        original_filename: 'Release_Checklist.pdf',
        stored_filename: pdfStored,
        extension: 'pdf',
        mime_type: 'application/pdf',
        size: pdfBytes.length,
        current_version: 1,
        uploaded_by: 1,
        related_project: 1,
        related_team: 1,
        related_task: null,
        related_conversation_id: null,
        related_meeting_id: null,
        status: 'active',
        created_at: now,
        updated_at: now,
      },
    ],
    versions: [
      {
        id: 1,
        managed_file: 1,
        version_number: 1,
        stored_filename: guideStored,
        original_filename: 'Operating_Handbook.txt',
        mime_type: 'text/plain',
        size: Buffer.byteLength(guideText, 'utf8'),
        change_note: 'Initial upload',
        uploaded_by: 1,
        created_at: now,
      },
      {
        id: 2,
        managed_file: 2,
        version_number: 1,
        stored_filename: csvStored,
        original_filename: 'Delivery_Roadmap.csv',
        mime_type: 'text/csv',
        size: Buffer.byteLength(csvText, 'utf8'),
        change_note: 'Initial upload',
        uploaded_by: 2,
        created_at: now,
      },
      {
        id: 3,
        managed_file: 3,
        version_number: 1,
        stored_filename: pdfStored,
        original_filename: 'Release_Checklist.pdf',
        mime_type: 'application/pdf',
        size: pdfBytes.length,
        change_note: 'Initial upload',
        uploaded_by: 1,
        created_at: now,
      },
    ],
    permissions: [
      { id: 1, managed_file: 1, user: 1, permission: 'owner', granted_by: 1, created_at: now, updated_at: now },
      { id: 2, managed_file: 1, user: 2, permission: 'editor', granted_by: 1, created_at: now, updated_at: now },
      { id: 3, managed_file: 1, user: 5, permission: 'viewer', granted_by: 1, created_at: now, updated_at: now },
      { id: 4, managed_file: 2, user: 2, permission: 'owner', granted_by: 2, created_at: now, updated_at: now },
      { id: 5, managed_file: 3, user: 1, permission: 'owner', granted_by: 1, created_at: now, updated_at: now },
    ],
    comments: [
      {
        id: 1,
        managed_file: 3,
        user: 2,
        parent_comment: null,
        content: 'Please verify private storage headers before approving final sign-off.',
        created_at: now,
        updated_at: now,
      },
    ],
    activities: [
      { id: 1, managed_file: 1, actor: 1, action: 'file_uploaded', metadata: { filename: 'Operating_Handbook.txt' }, created_at: now },
      { id: 2, managed_file: 2, actor: 2, action: 'file_uploaded', metadata: { filename: 'Delivery_Roadmap.csv' }, created_at: now },
      { id: 3, managed_file: 3, actor: 1, action: 'file_uploaded', metadata: { filename: 'Release_Checklist.pdf' }, created_at: now },
    ],
  };
}

export function createFilesStore(
  organizationsStore,
  teamsStore,
  projectsStore,
  tasksStore,
  notificationsStore = null,
  {
    filePath = DEFAULT_DATA_FILE,
    storageDir = DEFAULT_STORAGE_DIR,
    maxUploadBytes = MAX_DOCUMENT_BYTES,
    persist = true,
  } = {}
) {
  fs.mkdirSync(storageDir, { recursive: true });

  function load() {
    if (persist && fs.existsSync(filePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (parsed && Array.isArray(parsed.files) && Array.isArray(parsed.folders)) {
          return parsed;
        }
      } catch {
        // Fallback to seed state
      }
    }
    const seeded = makeSeedState(storageDir);
    if (persist) {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, JSON.stringify(seeded, null, 2), 'utf8');
    }
    return seeded;
  }

  const state = load();

  function save() {
    if (!persist) return;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf8');
  }

  function resolveActor(actorId, expectedOrgId = null) {
    const idNum = Number(actorId) || 1;
    const actor = organizationsStore.getRawMembershipById(idNum);
    if (!actor) throw new ApiError(404, 'Active employee identity not found.');
    if (expectedOrgId != null && actor.organization !== Number(expectedOrgId)) {
      throw new ApiError(403, 'Cross-organization access denied.');
    }
    return actor;
  }

  function getUserPermissionLevel(fileRecord, actor) {
    if (!actor || actor.organization !== fileRecord.organization) return null;
    if (actor.role === 'organization_admin') return 'owner';
    if (fileRecord.uploaded_by === actor.id) return 'owner';
    const explicit = state.permissions.find(
      (p) => p.managed_file === fileRecord.id && p.user === actor.id
    );
    return explicit ? explicit.permission : null;
  }

  function canView(fileRecord, actor) {
    const level = getUserPermissionLevel(fileRecord, actor);
    return level === 'owner' || level === 'editor' || level === 'viewer';
  }

  function canEdit(fileRecord, actor) {
    const level = getUserPermissionLevel(fileRecord, actor);
    return level === 'owner' || level === 'editor';
  }

  function canManage(fileRecord, actor) {
    return getUserPermissionLevel(fileRecord, actor) === 'owner';
  }

  function hasFolderCycle(folderId, newParentId) {
    if (newParentId === null || newParentId === undefined || newParentId === '') return false;
    const targetId = Number(folderId);
    let curId = Number(newParentId);
    const visited = new Set();
    while (curId && !visited.has(curId)) {
      if (curId === targetId) return true;
      visited.add(curId);
      const node = state.folders.find((f) => f.id === curId);
      curId = node?.parent_folder || null;
    }
    return false;
  }

  function deduplicateDisplayName(orgId, folderId, baseName, excludeFileId = null) {
    const normFolder = folderId ? Number(folderId) : null;
    const existing = new Set(
      state.files
        .filter(
          (f) =>
            f.status === 'active' &&
            f.organization === Number(orgId) &&
            (f.folder || null) === normFolder &&
            f.id !== excludeFileId
        )
        .map((f) => f.name.toLowerCase())
    );
    if (!existing.has(baseName.toLowerCase())) return baseName;
    const dotIdx = baseName.lastIndexOf('.');
    const stem = dotIdx > 0 ? baseName.slice(0, dotIdx) : baseName;
    const ext = dotIdx > 0 ? baseName.slice(dotIdx) : '';
    let counter = 1;
    let candidate = `${stem} (${counter})${ext}`;
    while (existing.has(candidate.toLowerCase())) {
      counter += 1;
      candidate = `${stem} (${counter})${ext}`;
    }
    return candidate;
  }

  function recordActivity(fileId, actorId, action, metadata = {}) {
    state.activities.unshift({
      id: state.nextActivityId++,
      managed_file: Number(fileId),
      actor: actorId ? Number(actorId) : null,
      action,
      metadata,
      created_at: new Date().toISOString(),
    });
  }

  function notifyUser({ orgId, recipientId, senderId, title, message, fileId, dedupKey }) {
    if (!notificationsStore || !recipientId) return;
    if (typeof notificationsStore.createNotification === 'function') {
      try {
        notificationsStore.createNotification({
          organization: orgId,
          recipient: recipientId,
          sender: senderId || null,
          notification_type: 'DOCUMENT_UPDATE',
          category: 'SYSTEM',
          title,
          message,
          related_object_type: 'file',
          related_object_id: String(fileId),
          action_url: `/files/${fileId}`,
          priority: 'NORMAL',
          dedup_key: dedupKey || null,
          allow_self: false,
        });
      } catch {
        // Non-blocking notification error
      }
    }
  }

  function serializeFolder(f) {
    const creator = f.created_by ? organizationsStore.getRawMembershipById(f.created_by) : null;
    const proj = f.related_project ? projectsStore.getRawProjectById(f.related_project) : null;
    const team = f.related_team ? teamsStore.getRawTeamById?.(f.related_team) : null;
    return {
      ...f,
      created_by_name: creator?.full_name || null,
      project_name: proj?.name || null,
      team_name: team?.name || null,
      subfolder_count: state.folders.filter((sub) => sub.parent_folder === f.id).length,
      file_count: state.files.filter((file) => file.status === 'active' && file.folder === f.id).length,
    };
  }

  function serializeFile(f, actor = null) {
    const uploader = f.uploaded_by ? organizationsStore.getRawMembershipById(f.uploaded_by) : null;
    const folder = f.folder ? state.folders.find((fld) => fld.id === f.folder) : null;
    const proj = f.related_project ? projectsStore.getRawProjectById(f.related_project) : null;
    const team = f.related_team ? teamsStore.getRawTeamById?.(f.related_team) : null;
    const task = f.related_task ? tasksStore.getRawTaskById?.(f.related_task) : null;
    const permCount = state.permissions.filter((p) => p.managed_file === f.id).length;
    const commentCount = state.comments.filter((c) => c.managed_file === f.id).length;

    // Deliberately strip stored_filename so internal disk paths are never exposed.
    const { stored_filename, ...safeFields } = f;
    return {
      ...safeFields,
      uploaded_by_name: uploader?.full_name || 'Member',
      folder_name: folder?.name || null,
      project_name: proj?.name || null,
      team_name: team?.name || null,
      task_key: task?.task_key || null,
      shared_count: Math.max(0, permCount - 1),
      comment_count: commentCount,
      my_permission: actor ? getUserPermissionLevel(f, actor) : null,
      can_preview: INLINE_PREVIEW_EXTS.has(f.extension),
      download_url: `/api/files/${f.id}/download`,
    };
  }

  function serializeVersion(v) {
    const uploader = v.uploaded_by ? organizationsStore.getRawMembershipById(v.uploaded_by) : null;
    const { stored_filename, ...safeFields } = v;
    return {
      ...safeFields,
      uploaded_by_name: uploader?.full_name || 'Member',
      download_url: `/api/files/${v.managed_file}/versions/${v.id}/download`,
    };
  }

  function serializePermission(p) {
    const user = organizationsStore.getRawMembershipById(p.user);
    const grantor = p.granted_by ? organizationsStore.getRawMembershipById(p.granted_by) : null;
    return {
      ...p,
      user_name: user?.full_name || 'Member',
      user_email: user?.email || '',
      granted_by_name: grantor?.full_name || null,
    };
  }

  function serializeComment(c) {
    const user = organizationsStore.getRawMembershipById(c.user);
    return {
      ...c,
      user_name: user?.full_name || 'Member',
    };
  }

  function buildBreadcrumb(folderId) {
    const chain = [];
    let curId = folderId ? Number(folderId) : null;
    const seen = new Set();
    while (curId && !seen.has(curId)) {
      seen.add(curId);
      const fld = state.folders.find((f) => f.id === curId);
      if (!fld) break;
      chain.unshift({ id: fld.id, name: fld.name, parent_folder: fld.parent_folder });
      curId = fld.parent_folder;
    }
    return chain;
  }

  return {
    // -------- Folders --------
    listFolders({ organization, search = '' } = {}, actorId = null) {
      const actor = resolveActor(actorId, organization || null);
      let rows = state.folders.filter((f) => f.organization === actor.organization);
      const q = String(search || '').trim().toLowerCase();
      if (q) {
        rows = rows.filter(
          (f) =>
            f.name.toLowerCase().includes(q) ||
            String(f.description || '').toLowerCase().includes(q)
        );
      }
      rows.sort((a, b) => a.name.localeCompare(b.name));
      return { count: rows.length, results: rows.map(serializeFolder) };
    },

    createFolder(payload = {}, actorId = null) {
      const orgId = Number(payload.organization) || 1;
      const actor = resolveActor(actorId, orgId);
      const name = String(payload.name || '').trim();
      if (name.length < 2) {
        throw new ApiError(400, 'Folder name must be at least 2 characters.');
      }
      const parentId = payload.parent_folder ? Number(payload.parent_folder) : null;
      if (parentId) {
        const parent = state.folders.find((f) => f.id === parentId);
        if (!parent) throw new ApiError(404, 'Parent folder not found.');
        if (parent.organization !== orgId) {
          throw new ApiError(403, 'Parent folder belongs to another organization.');
        }
      }
      const now = new Date().toISOString();
      const folder = {
        id: state.nextFolderId++,
        organization: orgId,
        parent_folder: parentId,
        name: name.slice(0, 160),
        description: String(payload.description || '').trim(),
        visibility: ['organization', 'team', 'project', 'private'].includes(payload.visibility)
          ? payload.visibility
          : 'organization',
        related_project: payload.related_project ? Number(payload.related_project) : null,
        related_team: payload.related_team ? Number(payload.related_team) : null,
        created_by: actor.id,
        created_at: now,
        updated_at: now,
      };
      state.folders.push(folder);
      save();
      return serializeFolder(folder);
    },

    updateFolder(folderId, payload = {}, actorId = null) {
      const folder = state.folders.find((f) => f.id === Number(folderId));
      if (!folder) throw new ApiError(404, 'Folder not found.');
      const actor = resolveActor(actorId, folder.organization);
      if (actor.role !== 'organization_admin' && folder.created_by !== actor.id) {
        throw new ApiError(403, 'Only folder creator or admin can edit this folder.');
      }
      if (payload.parent_folder !== undefined) {
        const nextParent =
          payload.parent_folder === null || payload.parent_folder === ''
            ? null
            : Number(payload.parent_folder);
        if (nextParent !== null) {
          const parent = state.folders.find((f) => f.id === nextParent);
          if (!parent) throw new ApiError(404, 'Target parent folder not found.');
          if (parent.organization !== folder.organization) {
            throw new ApiError(403, 'Cannot move folder across organizations.');
          }
          if (hasFolderCycle(folder.id, nextParent)) {
            throw new ApiError(400, 'Circular folder movement is not allowed.');
          }
        }
        folder.parent_folder = nextParent;
      }
      if (payload.name !== undefined) {
        const name = String(payload.name).trim();
        if (name.length < 2) throw new ApiError(400, 'Folder name must be at least 2 characters.');
        folder.name = name.slice(0, 160);
      }
      if (payload.description !== undefined) folder.description = String(payload.description).trim();
      folder.updated_at = new Date().toISOString();
      save();
      return serializeFolder(folder);
    },

    deleteFolder(folderId, actorId = null) {
      const folder = state.folders.find((f) => f.id === Number(folderId));
      if (!folder) throw new ApiError(404, 'Folder not found.');
      const actor = resolveActor(actorId, folder.organization);
      if (actor.role !== 'organization_admin' && folder.created_by !== actor.id) {
        throw new ApiError(403, 'Only folder creator or admin can delete this folder.');
      }
      const hasSubfolders = state.folders.some((f) => f.parent_folder === folder.id);
      const hasFiles = state.files.some((f) => f.status === 'active' && f.folder === folder.id);
      if (hasSubfolders || hasFiles) {
        throw new ApiError(
          400,
          'Folder is not empty. Move or remove its files and subfolders before deleting.'
        );
      }
      state.folders = state.folders.filter((f) => f.id !== folder.id);
      save();
    },

    getFolderContents(folderId, actorId = null) {
      const folder = state.folders.find((f) => f.id === Number(folderId));
      if (!folder) throw new ApiError(404, 'Folder not found.');
      const actor = resolveActor(actorId, folder.organization);
      const subfolders = state.folders
        .filter((f) => f.parent_folder === folder.id)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(serializeFolder);
      const files = state.files
        .filter((f) => f.status === 'active' && f.folder === folder.id && canView(f, actor))
        .map((f) => serializeFile(f, actor));
      return {
        folder: serializeFolder(folder),
        breadcrumb: buildBreadcrumb(folder.id),
        subfolders,
        files,
      };
    },

    // -------- Files --------
    listFiles(query = {}, actorId = null) {
      const actor = resolveActor(actorId, query.organization || null);
      let rows = state.files.filter(
        (f) => f.status === 'active' && f.organization === actor.organization && canView(f, actor)
      );

      const scope = String(query.scope || 'all').toLowerCase();
      if (scope === 'mine') {
        rows = rows.filter((f) => f.uploaded_by === actor.id);
      } else if (scope === 'shared') {
        rows = rows.filter(
          (f) =>
            f.uploaded_by !== actor.id &&
            state.permissions.some((p) => p.managed_file === f.id && p.user === actor.id)
        );
      }

      const search = String(query.search || '').trim().toLowerCase();
      if (search) {
        rows = rows.filter(
          (f) =>
            f.name.toLowerCase().includes(search) ||
            f.original_filename.toLowerCase().includes(search)
        );
      }
      const ext = String(query.type || '').trim().toLowerCase();
      if (ext && ext !== 'all') {
        if (ext === 'image') rows = rows.filter((f) => ['png', 'jpg', 'jpeg', 'webp'].includes(f.extension));
        else if (ext === 'office') rows = rows.filter((f) => ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'].includes(f.extension));
        else rows = rows.filter((f) => f.extension === ext);
      }
      if (query.folder === 'root') rows = rows.filter((f) => !f.folder);
      else if (query.folder) rows = rows.filter((f) => f.folder === Number(query.folder));

      if (query.project && query.project !== 'all') {
        rows = rows.filter((f) => f.related_project === Number(query.project));
      }
      if (query.team && query.team !== 'all') {
        rows = rows.filter((f) => f.related_team === Number(query.team));
      }
      if (query.uploaded_by && query.uploaded_by !== 'all') {
        rows = rows.filter((f) => f.uploaded_by === Number(query.uploaded_by));
      }
      if (query.shared === 'true') {
        rows = rows.filter(
          (f) => state.permissions.filter((p) => p.managed_file === f.id).length > 1
        );
      }
      if (query.date_from) {
        const fromMs = new Date(query.date_from).getTime();
        if (Number.isFinite(fromMs)) rows = rows.filter((f) => new Date(f.created_at).getTime() >= fromMs);
      }
      if (query.date_to) {
        const toMs = new Date(`${query.date_to}T23:59:59.999Z`).getTime();
        if (Number.isFinite(toMs)) rows = rows.filter((f) => new Date(f.created_at).getTime() <= toMs);
      }

      const sort = String(query.sort || '-updated_at');
      const sorters = {
        name: (a, b) => a.name.localeCompare(b.name),
        '-name': (a, b) => b.name.localeCompare(a.name),
        size: (a, b) => a.size - b.size,
        '-size': (a, b) => b.size - a.size,
        created_at: (a, b) => new Date(a.created_at) - new Date(b.created_at),
        '-created_at': (a, b) => new Date(b.created_at) - new Date(a.created_at),
        updated_at: (a, b) => new Date(a.updated_at) - new Date(b.updated_at),
        '-updated_at': (a, b) => new Date(b.updated_at) - new Date(a.updated_at),
      };
      rows.sort(sorters[sort] || sorters['-updated_at']);

      const total = rows.length;
      const page = Math.max(1, Number(query.page) || 1);
      const pageSize = Math.min(100, Math.max(1, Number(query.page_size) || 24));
      const paged = rows.slice((page - 1) * pageSize, page * pageSize);

      return {
        count: total,
        page,
        page_size: pageSize,
        total_pages: Math.max(1, Math.ceil(total / pageSize)),
        results: paged.map((f) => serializeFile(f, actor)),
      };
    },

    getFile(fileId, actorId = null) {
      const record = state.files.find((f) => f.id === Number(fileId) && f.status === 'active');
      if (!record) throw new ApiError(404, 'File not found.');
      const actor = resolveActor(actorId, record.organization);
      if (!canView(record, actor)) {
        throw new ApiError(403, 'You do not have permission to access this file.');
      }
      return {
        ...serializeFile(record, actor),
        breadcrumb: record.folder ? buildBreadcrumb(record.folder) : [],
      };
    },

    uploadFile({ filename, buffer, fields = {} }, actorId = null) {
      const orgId = Number(fields.organization) || 1;
      const actor = resolveActor(actorId, orgId);
      const meta = validateDocumentUpload(filename, buffer, maxUploadBytes);

      const folderId = fields.folder ? Number(fields.folder) : null;
      if (folderId) {
        const folder = state.folders.find((f) => f.id === folderId);
        if (!folder) throw new ApiError(404, 'Target folder not found.');
        if (folder.organization !== orgId) {
          throw new ApiError(403, 'Folder belongs to another organization.');
        }
      }

      const storedName = `${crypto.randomUUID().replace(/-/g, '')}.${meta.extension}`;
      const absPath = resolveConfinedPath(storageDir, storedName);
      fs.writeFileSync(absPath, buffer);

      const requestedName = String(fields.name || meta.cleanName).trim().slice(0, 200);
      const displayName = deduplicateDisplayName(orgId, folderId, requestedName);
      const now = new Date().toISOString();

      const record = {
        id: state.nextFileId++,
        organization: orgId,
        folder: folderId,
        name: displayName,
        original_filename: meta.cleanName,
        stored_filename: storedName,
        extension: meta.extension,
        mime_type: meta.mimeType,
        size: meta.size,
        current_version: 1,
        uploaded_by: actor.id,
        related_project: fields.related_project ? Number(fields.related_project) : null,
        related_team: fields.related_team ? Number(fields.related_team) : null,
        related_task: fields.related_task ? Number(fields.related_task) : null,
        related_conversation_id: fields.related_conversation_id
          ? Number(fields.related_conversation_id)
          : null,
        related_meeting_id: fields.related_meeting_id ? Number(fields.related_meeting_id) : null,
        status: 'active',
        created_at: now,
        updated_at: now,
      };
      state.files.unshift(record);
      state.versions.push({
        id: state.nextVersionId++,
        managed_file: record.id,
        version_number: 1,
        stored_filename: storedName,
        original_filename: meta.cleanName,
        mime_type: meta.mimeType,
        size: meta.size,
        change_note: String(fields.change_note || 'Initial upload').trim().slice(0, 255),
        uploaded_by: actor.id,
        created_at: now,
      });
      state.permissions.push({
        id: state.nextPermissionId++,
        managed_file: record.id,
        user: actor.id,
        permission: 'owner',
        granted_by: actor.id,
        created_at: now,
        updated_at: now,
      });
      recordActivity(record.id, actor.id, 'file_uploaded', {
        filename: meta.cleanName,
        size: meta.size,
      });
      save();
      return serializeFile(record, actor);
    },

    updateFile(fileId, payload = {}, actorId = null) {
      const record = state.files.find((f) => f.id === Number(fileId) && f.status === 'active');
      if (!record) throw new ApiError(404, 'File not found.');
      const actor = resolveActor(actorId, record.organization);
      if (!canEdit(record, actor)) {
        throw new ApiError(403, 'You do not have permission to edit this file.');
      }

      const oldName = record.name;
      const oldFolder = record.folder;
      if (payload.folder !== undefined) {
        const nextFolder =
          payload.folder === null || payload.folder === '' ? null : Number(payload.folder);
        if (nextFolder !== null) {
          const fld = state.folders.find((f) => f.id === nextFolder);
          if (!fld) throw new ApiError(404, 'Destination folder not found.');
          if (fld.organization !== record.organization) {
            throw new ApiError(403, 'Cannot move file across organizations.');
          }
        }
        record.folder = nextFolder;
      }
      if (payload.name !== undefined) {
        const clean = String(payload.name).trim();
        if (clean.length < 1) throw new ApiError(400, 'File name cannot be empty.');
        record.name = deduplicateDisplayName(
          record.organization,
          record.folder,
          clean.slice(0, 200),
          record.id
        );
      }
      if (payload.related_project !== undefined) {
        record.related_project = payload.related_project ? Number(payload.related_project) : null;
      }
      if (payload.related_team !== undefined) {
        record.related_team = payload.related_team ? Number(payload.related_team) : null;
      }
      record.updated_at = new Date().toISOString();

      if (record.name !== oldName) {
        recordActivity(record.id, actor.id, 'file_renamed', { from: oldName, to: record.name });
      }
      if (record.folder !== oldFolder) {
        recordActivity(record.id, actor.id, 'file_moved', {
          from_folder: oldFolder,
          to_folder: record.folder,
        });
      }
      save();
      return serializeFile(record, actor);
    },

    deleteFile(fileId, actorId = null) {
      const record = state.files.find((f) => f.id === Number(fileId) && f.status === 'active');
      if (!record) throw new ApiError(404, 'File not found.');
      const actor = resolveActor(actorId, record.organization);
      if (!canManage(record, actor)) {
        throw new ApiError(403, 'Only the file owner or admin can delete this file.');
      }
      record.status = 'deleted';
      record.updated_at = new Date().toISOString();
      recordActivity(record.id, actor.id, 'file_deleted', { name: record.name });
      save();
    },

    getFileForDownload(fileId, actorId = null, { inline = false } = {}) {
      const record = state.files.find((f) => f.id === Number(fileId) && f.status === 'active');
      if (!record) throw new ApiError(404, 'File not found.');
      const actor = resolveActor(actorId, record.organization);
      if (!canView(record, actor)) {
        throw new ApiError(403, 'You do not have permission to download this file.');
      }
      const absPath = resolveConfinedPath(storageDir, record.stored_filename);
      if (!fs.existsSync(absPath)) {
        throw new ApiError(404, 'File content missing from storage.');
      }
      recordActivity(record.id, actor.id, 'file_downloaded', {
        version: record.current_version,
        inline: Boolean(inline),
      });
      save();
      return {
        absPath,
        mimeType: record.mime_type,
        filename: record.original_filename,
        extension: record.extension,
        allowInline: Boolean(inline) && INLINE_PREVIEW_EXTS.has(record.extension),
      };
    },

    // -------- Versions --------
    listVersions(fileId, actorId = null) {
      const record = state.files.find((f) => f.id === Number(fileId) && f.status === 'active');
      if (!record) throw new ApiError(404, 'File not found.');
      const actor = resolveActor(actorId, record.organization);
      if (!canView(record, actor)) {
        throw new ApiError(403, 'Access denied.');
      }
      const rows = state.versions
        .filter((v) => v.managed_file === record.id)
        .sort((a, b) => b.version_number - a.version_number);
      return { count: rows.length, results: rows.map(serializeVersion) };
    },

    uploadVersion(fileId, { filename, buffer, changeNote = '' }, actorId = null) {
      const record = state.files.find((f) => f.id === Number(fileId) && f.status === 'active');
      if (!record) throw new ApiError(404, 'File not found.');
      const actor = resolveActor(actorId, record.organization);
      if (!canEdit(record, actor)) {
        throw new ApiError(403, 'Editor or owner permission required to upload a new version.');
      }
      const meta = validateDocumentUpload(filename, buffer, maxUploadBytes);
      const storedName = `${crypto.randomUUID().replace(/-/g, '')}.${meta.extension}`;
      fs.writeFileSync(resolveConfinedPath(storageDir, storedName), buffer);

      const nextVer = record.current_version + 1;
      const now = new Date().toISOString();
      const version = {
        id: state.nextVersionId++,
        managed_file: record.id,
        version_number: nextVer,
        stored_filename: storedName,
        original_filename: meta.cleanName,
        mime_type: meta.mimeType,
        size: meta.size,
        change_note: String(changeNote || `Uploaded version ${nextVer}`).trim().slice(0, 255),
        uploaded_by: actor.id,
        created_at: now,
      };
      state.versions.push(version);
      record.stored_filename = storedName;
      record.original_filename = meta.cleanName;
      record.extension = meta.extension;
      record.mime_type = meta.mimeType;
      record.size = meta.size;
      record.current_version = nextVer;
      record.updated_at = now;
      recordActivity(record.id, actor.id, 'version_uploaded', {
        version: nextVer,
        filename: meta.cleanName,
      });

      // Notify collaborators about the new version
      const recipients = state.permissions
        .filter((p) => p.managed_file === record.id && p.user !== actor.id)
        .map((p) => p.user);
      for (const uid of recipients) {
        notifyUser({
          orgId: record.organization,
          recipientId: uid,
          senderId: actor.id,
          fileId: record.id,
          title: `New version: ${record.name}`,
          message: `${actor.full_name} uploaded v${nextVer} of "${record.name}".`,
          dedupKey: `file:${record.id}:ver:${nextVer}:user:${uid}`,
        });
      }
      save();
      return serializeVersion(version);
    },

    getVersionForDownload(fileId, versionId, actorId = null) {
      const record = state.files.find((f) => f.id === Number(fileId) && f.status === 'active');
      if (!record) throw new ApiError(404, 'File not found.');
      const actor = resolveActor(actorId, record.organization);
      if (!canView(record, actor)) {
        throw new ApiError(403, 'Access denied.');
      }
      const ver = state.versions.find(
        (v) => v.managed_file === record.id && v.id === Number(versionId)
      );
      if (!ver) throw new ApiError(404, 'File version not found.');
      const absPath = resolveConfinedPath(storageDir, ver.stored_filename);
      if (!fs.existsSync(absPath)) {
        throw new ApiError(404, 'Version file missing from storage.');
      }
      return {
        absPath,
        mimeType: ver.mime_type,
        filename: ver.original_filename,
        allowInline: false,
      };
    },

    restoreVersion(fileId, versionId, actorId = null) {
      const record = state.files.find((f) => f.id === Number(fileId) && f.status === 'active');
      if (!record) throw new ApiError(404, 'File not found.');
      const actor = resolveActor(actorId, record.organization);
      if (!canManage(record, actor)) {
        throw new ApiError(403, 'Only file owner or admin can restore versions.');
      }
      const ver = state.versions.find(
        (v) => v.managed_file === record.id && v.id === Number(versionId)
      );
      if (!ver) throw new ApiError(404, 'File version not found.');

      const nextVer = record.current_version + 1;
      const now = new Date().toISOString();
      const restoredEntry = {
        id: state.nextVersionId++,
        managed_file: record.id,
        version_number: nextVer,
        stored_filename: ver.stored_filename,
        original_filename: ver.original_filename,
        mime_type: ver.mime_type,
        size: ver.size,
        change_note: `Restored from v${ver.version_number}`,
        uploaded_by: actor.id,
        created_at: now,
      };
      state.versions.push(restoredEntry);
      record.stored_filename = ver.stored_filename;
      record.original_filename = ver.original_filename;
      record.mime_type = ver.mime_type;
      record.size = ver.size;
      record.current_version = nextVer;
      record.updated_at = now;
      recordActivity(record.id, actor.id, 'file_restored', {
        from_version: ver.version_number,
        new_version: nextVer,
      });
      save();
      return serializeFile(record, actor);
    },

    // -------- Permissions & Sharing --------
    listPermissions(fileId, actorId = null) {
      const record = state.files.find((f) => f.id === Number(fileId) && f.status === 'active');
      if (!record) throw new ApiError(404, 'File not found.');
      const actor = resolveActor(actorId, record.organization);
      if (!canView(record, actor)) {
        throw new ApiError(403, 'Access denied.');
      }
      const rows = state.permissions.filter((p) => p.managed_file === record.id);
      return { results: rows.map(serializePermission) };
    },

    shareFile(fileId, payload = {}, actorId = null) {
      const record = state.files.find((f) => f.id === Number(fileId) && f.status === 'active');
      if (!record) throw new ApiError(404, 'File not found.');
      const actor = resolveActor(actorId, record.organization);
      if (!canManage(record, actor)) {
        throw new ApiError(403, 'Only file owner or admin can share this file.');
      }
      const targetId = Number(payload.user);
      const target = organizationsStore.getRawMembershipById(targetId);
      if (!target) throw new ApiError(404, 'Selected user not found.');
      if (target.organization !== record.organization) {
        throw new ApiError(403, 'Cannot share files across organizations.');
      }
      const permValue = String(payload.permission || 'viewer').toLowerCase();
      if (!['owner', 'editor', 'viewer'].includes(permValue)) {
        throw new ApiError(400, 'Permission must be owner, editor, or viewer.');
      }
      const now = new Date().toISOString();
      let existing = state.permissions.find(
        (p) => p.managed_file === record.id && p.user === target.id
      );
      let action = 'permission_updated';
      if (existing) {
        existing.permission = permValue;
        existing.granted_by = actor.id;
        existing.updated_at = now;
      } else {
        action = 'file_shared';
        existing = {
          id: state.nextPermissionId++,
          managed_file: record.id,
          user: target.id,
          permission: permValue,
          granted_by: actor.id,
          created_at: now,
          updated_at: now,
        };
        state.permissions.push(existing);
      }
      recordActivity(record.id, actor.id, action, {
        user: target.id,
        user_name: target.full_name,
        permission: permValue,
      });
      notifyUser({
        orgId: record.organization,
        recipientId: target.id,
        senderId: actor.id,
        fileId: record.id,
        title: `File shared: ${record.name}`,
        message: `${actor.full_name} granted you ${permValue} access to "${record.name}".`,
        dedupKey: `file:${record.id}:share:${target.id}:${permValue}`,
      });
      save();
      return serializePermission(existing);
    },

    updatePermission(permissionId, payload = {}, actorId = null) {
      const perm = state.permissions.find((p) => p.id === Number(permissionId));
      if (!perm) throw new ApiError(404, 'Permission record not found.');
      const record = state.files.find((f) => f.id === perm.managed_file && f.status === 'active');
      if (!record) throw new ApiError(404, 'File not found.');
      const actor = resolveActor(actorId, record.organization);
      if (!canManage(record, actor)) {
        throw new ApiError(403, 'Only file owner or admin can update permissions.');
      }
      const permValue = String(payload.permission || '').toLowerCase();
      if (!['owner', 'editor', 'viewer'].includes(permValue)) {
        throw new ApiError(400, 'Permission must be owner, editor, or viewer.');
      }
      perm.permission = permValue;
      perm.updated_at = new Date().toISOString();
      recordActivity(record.id, actor.id, 'permission_updated', {
        user: perm.user,
        permission: permValue,
      });
      save();
      return serializePermission(perm);
    },

    revokePermission(permissionId, actorId = null) {
      const perm = state.permissions.find((p) => p.id === Number(permissionId));
      if (!perm) throw new ApiError(404, 'Permission record not found.');
      const record = state.files.find((f) => f.id === perm.managed_file && f.status === 'active');
      if (!record) throw new ApiError(404, 'File not found.');
      const actor = resolveActor(actorId, record.organization);
      if (!canManage(record, actor)) {
        throw new ApiError(403, 'Only file owner or admin can revoke permissions.');
      }
      if (perm.user === record.uploaded_by && perm.permission === 'owner') {
        throw new ApiError(400, 'Cannot revoke the original file owner permission.');
      }
      state.permissions = state.permissions.filter((p) => p.id !== perm.id);
      recordActivity(record.id, actor.id, 'permission_revoked', { user: perm.user });
      save();
    },

    // -------- Comments --------
    listComments(fileId, actorId = null) {
      const record = state.files.find((f) => f.id === Number(fileId) && f.status === 'active');
      if (!record) throw new ApiError(404, 'File not found.');
      const actor = resolveActor(actorId, record.organization);
      if (!canView(record, actor)) {
        throw new ApiError(403, 'Access denied.');
      }
      const rows = state.comments
        .filter((c) => c.managed_file === record.id)
        .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
      return { results: rows.map(serializeComment) };
    },

    addComment(fileId, payload = {}, actorId = null) {
      const record = state.files.find((f) => f.id === Number(fileId) && f.status === 'active');
      if (!record) throw new ApiError(404, 'File not found.');
      const actor = resolveActor(actorId, record.organization);
      if (!canView(record, actor)) {
        throw new ApiError(403, 'Access denied.');
      }
      const content = String(payload.content || '').trim();
      if (!content) throw new ApiError(400, 'Comment content cannot be empty.');
      const parentId = payload.parent_comment ? Number(payload.parent_comment) : null;
      if (parentId) {
        const parent = state.comments.find(
          (c) => c.id === parentId && c.managed_file === record.id
        );
        if (!parent) throw new ApiError(404, 'Parent comment not found.');
      }
      const now = new Date().toISOString();
      const comment = {
        id: state.nextCommentId++,
        managed_file: record.id,
        user: actor.id,
        parent_comment: parentId,
        content: content.slice(0, 2000),
        created_at: now,
        updated_at: now,
      };
      state.comments.push(comment);
      recordActivity(record.id, actor.id, 'comment_added', { comment_id: comment.id });
      save();
      return serializeComment(comment);
    },

    updateComment(commentId, payload = {}, actorId = null) {
      const comment = state.comments.find((c) => c.id === Number(commentId));
      if (!comment) throw new ApiError(404, 'Comment not found.');
      const record = state.files.find((f) => f.id === comment.managed_file && f.status === 'active');
      if (!record) throw new ApiError(404, 'File not found.');
      const actor = resolveActor(actorId, record.organization);
      if (comment.user !== actor.id) {
        throw new ApiError(403, 'You can only edit your own comments.');
      }
      const content = String(payload.content || '').trim();
      if (!content) throw new ApiError(400, 'Comment content cannot be empty.');
      comment.content = content.slice(0, 2000);
      comment.updated_at = new Date().toISOString();
      save();
      return serializeComment(comment);
    },

    deleteComment(commentId, actorId = null) {
      const comment = state.comments.find((c) => c.id === Number(commentId));
      if (!comment) throw new ApiError(404, 'Comment not found.');
      const record = state.files.find((f) => f.id === comment.managed_file && f.status === 'active');
      if (!record) throw new ApiError(404, 'File not found.');
      const actor = resolveActor(actorId, record.organization);
      if (comment.user !== actor.id && actor.role !== 'organization_admin') {
        throw new ApiError(403, 'You can only delete your own comments.');
      }
      state.comments = state.comments.filter(
        (c) => c.id !== comment.id && c.parent_comment !== comment.id
      );
      save();
    },

    // -------- Activity --------
    listActivity(fileId, actorId = null) {
      const record = state.files.find((f) => f.id === Number(fileId) && f.status === 'active');
      if (!record) throw new ApiError(404, 'File not found.');
      const actor = resolveActor(actorId, record.organization);
      if (!canView(record, actor)) {
        throw new ApiError(403, 'Access denied.');
      }
      const rows = state.activities
        .filter((a) => a.managed_file === record.id)
        .slice(0, 100)
        .map((a) => {
          const actEmp = a.actor ? organizationsStore.getRawMembershipById(a.actor) : null;
          return { ...a, actor_name: actEmp?.full_name || 'System' };
        });
      return { results: rows };
    },
  };
}
