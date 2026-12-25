import { apiClient } from './api.js';

function actorHeaders(actorId) {
  return actorId ? { 'X-TeamFlow-Actor-Id': String(actorId) } : {};
}

export async function listNotifications(params = {}, actorId = 1, signal) {
  const response = await apiClient.get('/notifications/', {
    params,
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function listArchivedNotifications(params = {}, actorId = 1, signal) {
  const response = await apiClient.get('/notifications/archived/', {
    params,
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function getUnreadCount(actorId = 1, signal) {
  const response = await apiClient.get('/notifications/unread-count/', {
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function markNotificationRead(notificationId, actorId = 1) {
  const response = await apiClient.post(
    `/notifications/${notificationId}/read/`,
    {},
    { headers: actorHeaders(actorId) }
  );
  return response.data;
}

export async function markAllNotificationsRead(actorId = 1) {
  const response = await apiClient.post(
    '/notifications/read-all/',
    {},
    { headers: actorHeaders(actorId) }
  );
  return response.data;
}

export async function archiveNotification(notificationId, actorId = 1) {
  const response = await apiClient.post(
    `/notifications/${notificationId}/archive/`,
    {},
    { headers: actorHeaders(actorId) }
  );
  return response.data;
}

export async function deleteNotification(notificationId, actorId = 1) {
  await apiClient.delete(`/notifications/${notificationId}/`, {
    headers: actorHeaders(actorId),
  });
}

export async function clearReadNotifications(actorId = 1) {
  const response = await apiClient.delete('/notifications/clear-read/', {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function getNotificationPreferences(actorId = 1, signal) {
  const response = await apiClient.get('/notifications/preferences/', {
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function updateNotificationPreferences(payload, actorId = 1) {
  const response = await apiClient.patch('/notifications/preferences/', payload, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function listActivityFeed(params = {}, actorId = 1, signal) {
  const response = await apiClient.get('/activity/', {
    params,
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}
