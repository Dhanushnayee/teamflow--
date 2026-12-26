import { apiClient } from './api.js';
import { DEMO_ACTOR_ID } from '../utils/taskHelpers.js';

function actorHeaders(actorId = DEMO_ACTOR_ID) {
  return actorId ? { 'X-TeamFlow-Actor-Id': String(actorId) } : {};
}

// Folders
export async function listFolders(params = {}, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get('/file-folders/', {
    params,
    signal,
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function createFolder(payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post('/file-folders/', payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function updateFolder(folderId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.patch(`/file-folders/${folderId}/`, payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function deleteFolder(folderId, actorId = DEMO_ACTOR_ID) {
  await apiClient.delete(`/file-folders/${folderId}/`, {
    headers: actorHeaders(actorId),
  });
}

export async function getFolderContents(folderId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/file-folders/${folderId}/contents/`, {
    signal,
    headers: actorHeaders(actorId),
  });
  return res.data;
}

// Files
export async function listFiles(params = {}, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get('/files/', {
    params,
    signal,
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function getFile(fileId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/files/${fileId}/`, {
    signal,
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function uploadFile(formData, { onUploadProgress, actorId = DEMO_ACTOR_ID } = {}) {
  const res = await apiClient.post('/files/', formData, {
    headers: {
      ...actorHeaders(actorId),
      'Content-Type': 'multipart/form-data',
    },
    timeout: 60000,
    onUploadProgress,
  });
  return res.data;
}

export async function updateFile(fileId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.patch(`/files/${fileId}/`, payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function deleteFile(fileId, actorId = DEMO_ACTOR_ID) {
  await apiClient.delete(`/files/${fileId}/`, {
    headers: actorHeaders(actorId),
  });
}

export async function fetchFileBlob(
  fileId,
  { inline = false, versionId = null, signal, actorId = DEMO_ACTOR_ID } = {}
) {
  const url = versionId
    ? `/files/${fileId}/versions/${versionId}/download/`
    : `/files/${fileId}/download/`;
  const res = await apiClient.get(url, {
    params: inline ? { inline: '1' } : undefined,
    responseType: 'blob',
    signal,
    headers: actorHeaders(actorId),
    timeout: 30000,
  });
  return res.data;
}

export async function triggerSecureDownload(fileId, filename, { versionId = null, actorId = DEMO_ACTOR_ID } = {}) {
  const blob = await fetchFileBlob(fileId, { inline: false, versionId, actorId });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename || 'download';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

// Versions
export async function listFileVersions(fileId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/files/${fileId}/versions/`, {
    signal,
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function uploadFileVersion(
  fileId,
  formData,
  { onUploadProgress, actorId = DEMO_ACTOR_ID } = {}
) {
  const res = await apiClient.post(`/files/${fileId}/versions/`, formData, {
    headers: {
      ...actorHeaders(actorId),
      'Content-Type': 'multipart/form-data',
    },
    timeout: 60000,
    onUploadProgress,
  });
  return res.data;
}

export async function restoreFileVersion(fileId, versionId, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/files/${fileId}/versions/${versionId}/restore/`, {}, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

// Permissions
export async function listFilePermissions(fileId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/files/${fileId}/permissions/`, {
    signal,
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function shareFile(fileId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/files/${fileId}/permissions/`, payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function updateFilePermission(permissionId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.patch(`/file-permissions/${permissionId}/`, payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function revokeFilePermission(permissionId, actorId = DEMO_ACTOR_ID) {
  await apiClient.delete(`/file-permissions/${permissionId}/`, {
    headers: actorHeaders(actorId),
  });
}

// Comments
export async function listFileComments(fileId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/files/${fileId}/comments/`, {
    signal,
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function addFileComment(fileId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/files/${fileId}/comments/`, payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function updateFileComment(commentId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.patch(`/file-comments/${commentId}/`, payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function deleteFileComment(commentId, actorId = DEMO_ACTOR_ID) {
  await apiClient.delete(`/file-comments/${commentId}/`, {
    headers: actorHeaders(actorId),
  });
}

// Activity
export async function listFileActivity(fileId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/files/${fileId}/activity/`, {
    signal,
    headers: actorHeaders(actorId),
  });
  return res.data;
}
