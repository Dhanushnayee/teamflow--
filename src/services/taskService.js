import { apiClient } from './api.js';

function actorHeaders(actorId) {
  return actorId ? { 'X-TeamFlow-Actor-Id': String(actorId) } : {};
}

export async function getTasksStatistics(params = {}, signal) {
  const response = await apiClient.get('/tasks/statistics/', { params, signal });
  return response.data;
}

export async function listTasks(params = {}, signal) {
  const response = await apiClient.get('/tasks/', { params, signal });
  return response.data;
}

export async function getMyTasks(params = {}, signal) {
  const response = await apiClient.get('/tasks/my-tasks/', { params, signal });
  return response.data;
}

export async function getKanbanBoard(params = {}, signal) {
  const response = await apiClient.get('/tasks/kanban/', { params, signal });
  return response.data;
}

export async function getTaskCalendar(params = {}, actorId = null, signal = undefined) {
  const response = await apiClient.get('/tasks/calendar/', {
    params,
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function getTask(taskId, signal) {
  const response = await apiClient.get(`/tasks/${taskId}/`, { signal });
  return response.data;
}

export async function createTask(payload, actorId = 1) {
  const response = await apiClient.post('/tasks/', payload, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function updateTask(taskId, payload, actorId = 1) {
  const response = await apiClient.patch(`/tasks/${taskId}/`, payload, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function updateTaskStatus(taskId, payload, actorId = 1) {
  const response = await apiClient.patch(`/tasks/${taskId}/status/`, payload, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function deleteTask(taskId) {
  await apiClient.delete(`/tasks/${taskId}/`);
}

export async function listTaskActivities(taskId, signal) {
  const response = await apiClient.get(`/tasks/${taskId}/activities/`, { signal });
  return response.data;
}

export async function listTaskComments(taskId, signal) {
  const response = await apiClient.get(`/tasks/${taskId}/comments/`, { signal });
  return response.data;
}

export async function addTaskComment(taskId, payload, actorId = 1) {
  const response = await apiClient.post(`/tasks/${taskId}/comments/`, payload, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function updateTaskComment(taskId, commentId, payload, actorId = 1) {
  const response = await apiClient.patch(
    `/tasks/${taskId}/comments/${commentId}/`,
    payload,
    { headers: actorHeaders(actorId) }
  );
  return response.data;
}

export async function deleteTaskComment(taskId, commentId, actorId = 1) {
  await apiClient.delete(`/tasks/${taskId}/comments/${commentId}/`, {
    headers: actorHeaders(actorId),
  });
}

export async function listTaskAttachments(taskId, signal) {
  const response = await apiClient.get(`/tasks/${taskId}/attachments/`, { signal });
  return response.data;
}

export async function uploadTaskAttachment(taskId, file, actorId = 1) {
  const contentBase64 = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });

  const response = await apiClient.post(
    `/tasks/${taskId}/attachments/`,
    {
      filename: file.name,
      mime_type: file.type || 'application/octet-stream',
      content_base64: contentBase64,
    },
    { headers: actorHeaders(actorId) }
  );
  return response.data;
}

export async function deleteTaskAttachment(taskId, attachmentId, actorId = 1) {
  await apiClient.delete(`/tasks/${taskId}/attachments/${attachmentId}/`, {
    headers: actorHeaders(actorId),
  });
}
