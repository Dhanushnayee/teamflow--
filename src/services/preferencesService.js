import { apiClient } from './api.js';

function actorHeaders(actorId = null) {
  const headers = {};
  if (actorId != null && String(actorId).trim() !== '') {
    headers['X-TeamFlow-Actor-Id'] = String(actorId);
  }
  return headers;
}

export async function getMyProfile(actorId = null, signal) {
  const response = await apiClient.get('/profile/me/', {
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function updateMyProfile(payload, actorId = null) {
  const response = await apiClient.patch('/profile/me/', payload, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function uploadMyAvatar(file, actorId = null) {
  const formData = new FormData();
  formData.append('avatar', file);
  const response = await apiClient.post('/profile/me/avatar/', formData, {
    headers: {
      ...actorHeaders(actorId),
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
}

export async function deleteMyAvatar(actorId = null) {
  const response = await apiClient.delete('/profile/me/avatar/', {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function getPreferences(actorId = null, signal) {
  const response = await apiClient.get('/preferences/', {
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function updatePreferences(payload, actorId = null) {
  const response = await apiClient.patch('/preferences/', payload, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function updateAppearancePreferences(payload, actorId = null) {
  const response = await apiClient.patch('/preferences/appearance/', payload, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function updateLocalePreferences(payload, actorId = null) {
  const response = await apiClient.patch('/preferences/locale/', payload, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function getOrganizationSettings(orgId, actorId = null, signal) {
  const response = await apiClient.get(`/organizations/${orgId}/settings/`, {
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function updateOrganizationSettings(orgId, payload, actorId = null) {
  const response = await apiClient.patch(`/organizations/${orgId}/settings/`, payload, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function uploadOrganizationLogo(orgId, file, actorId = null) {
  const formData = new FormData();
  formData.append('logo', file);
  const response = await apiClient.post(`/organizations/${orgId}/logo/`, formData, {
    headers: {
      ...actorHeaders(actorId),
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
}

export async function deleteOrganizationLogo(orgId, actorId = null) {
  const response = await apiClient.delete(`/organizations/${orgId}/logo/`, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function getUserWorkspace(actorId = null, signal) {
  const response = await apiClient.get('/preferences/workspace/', {
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function updateUserWorkspace(payload, actorId = null) {
  const response = await apiClient.patch('/preferences/workspace/', payload, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function pinWorkspaceProject(projectId, actorId = null) {
  const response = await apiClient.post(
    '/preferences/workspace/pin/',
    { project_id: projectId },
    { headers: actorHeaders(actorId) }
  );
  return response.data;
}

export async function unpinWorkspaceProject(projectId, actorId = null) {
  const response = await apiClient.delete(`/preferences/workspace/pin/${projectId}/`, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function recordRecentWorkspaceItem(itemType, itemId, actorId = null) {
  const response = await apiClient.post(
    '/preferences/workspace/recent/',
    { item_type: itemType, item_id: itemId },
    { headers: actorHeaders(actorId) }
  );
  return response.data;
}
