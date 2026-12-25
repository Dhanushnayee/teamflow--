import { apiClient } from './api.js';

export async function listWhiteboards(params = {}) {
  const res = await apiClient.get('/whiteboards/', { params });
  return res.data;
}

export async function getWhiteboard(boardId) {
  const res = await apiClient.get(`/whiteboards/${boardId}/`);
  return res.data;
}

export async function createWhiteboard(payload) {
  const res = await apiClient.post('/whiteboards/', payload);
  return res.data;
}

export async function updateWhiteboard(boardId, payload) {
  const res = await apiClient.patch(`/whiteboards/${boardId}/`, payload);
  return res.data;
}

export async function deleteWhiteboard(boardId) {
  await apiClient.delete(`/whiteboards/${boardId}/`);
}

export async function duplicateWhiteboard(boardId) {
  const res = await apiClient.post(`/whiteboards/${boardId}/duplicate/`);
  return res.data;
}

export async function toggleFavoriteWhiteboard(boardId) {
  const res = await apiClient.post(`/whiteboards/${boardId}/favorite/`);
  return res.data;
}

export async function syncWhiteboardState(boardId, payload) {
  const res = await apiClient.put(`/whiteboards/${boardId}/state/`, payload);
  return res.data;
}

export async function listWhiteboardTemplates() {
  const res = await apiClient.get('/whiteboards/templates/');
  return res.data?.results || [];
}

export async function listCollaborators(boardId) {
  const res = await apiClient.get(`/whiteboards/${boardId}/collaborators/`);
  return res.data?.results || [];
}

export async function addCollaborator(boardId, payload) {
  const res = await apiClient.post(`/whiteboards/${boardId}/collaborators/`, payload);
  return res.data;
}

export async function removeCollaborator(boardId, collabId) {
  await apiClient.delete(`/whiteboards/${boardId}/collaborators/${collabId}/`);
}

export async function listBoardVersions(boardId) {
  const res = await apiClient.get(`/whiteboards/${boardId}/versions/`);
  return res.data?.results || [];
}

export async function createBoardVersion(boardId, label) {
  const res = await apiClient.post(`/whiteboards/${boardId}/versions/`, { label });
  return res.data;
}

export async function restoreBoardVersion(boardId, versionId) {
  const res = await apiClient.post(`/whiteboards/${boardId}/versions/${versionId}/restore/`);
  return res.data;
}

export async function uploadBoardImageAsset(boardId, file) {
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
  const res = await apiClient.post(`/whiteboards/${boardId}/assets/`, {
    filename: file.name,
    data_url: dataUrl,
  });
  return res.data;
}

export async function downloadBoardExport(boardId, format, fallbackTitle = 'whiteboard') {
  const res = await apiClient.get(`/whiteboards/${boardId}/export/`, {
    params: { format },
    responseType: 'blob',
  });
  const slug =
    String(fallbackTitle || 'whiteboard')
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'whiteboard';
  const blobUrl = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = `${slug}.${format}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}
