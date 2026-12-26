import { apiClient } from './api.js';

function actorHeaders(actorId) {
  return actorId ? { 'X-TeamFlow-Actor-Id': String(actorId) } : {};
}

export async function listConversations(params = {}, actorId = 1, signal) {
  const response = await apiClient.get('/chat/conversations/', {
    params,
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function getConversation(conversationId, actorId = 1, signal) {
  const response = await apiClient.get(`/chat/conversations/${conversationId}/`, {
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function createConversation(payload, actorId = 1) {
  const response = await apiClient.post('/chat/conversations/', payload, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function updateConversation(conversationId, payload, actorId = 1) {
  const response = await apiClient.patch(`/chat/conversations/${conversationId}/`, payload, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function deleteConversation(conversationId, actorId = 1) {
  await apiClient.delete(`/chat/conversations/${conversationId}/`, {
    headers: actorHeaders(actorId),
  });
}

export async function listParticipants(conversationId, actorId = 1, signal) {
  const response = await apiClient.get(`/chat/conversations/${conversationId}/participants/`, {
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function addParticipant(conversationId, payload, actorId = 1) {
  const response = await apiClient.post(
    `/chat/conversations/${conversationId}/participants/`,
    payload,
    { headers: actorHeaders(actorId) }
  );
  return response.data;
}

export async function removeParticipant(conversationId, participantId, actorId = 1) {
  await apiClient.delete(
    `/chat/conversations/${conversationId}/participants/${participantId}/`,
    { headers: actorHeaders(actorId) }
  );
}

export async function listMessages(conversationId, params = {}, actorId = 1, signal) {
  const response = await apiClient.get(`/chat/conversations/${conversationId}/messages/`, {
    params,
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function sendMessage(conversationId, payload, actorId = 1) {
  const response = await apiClient.post(
    `/chat/conversations/${conversationId}/messages/`,
    payload,
    { headers: actorHeaders(actorId) }
  );
  return response.data;
}

export async function editMessage(messageId, content, actorId = 1) {
  const response = await apiClient.patch(
    `/chat/messages/${messageId}/`,
    { content },
    { headers: actorHeaders(actorId) }
  );
  return response.data;
}

export async function deleteMessage(messageId, actorId = 1) {
  const response = await apiClient.delete(`/chat/messages/${messageId}/`, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function markMessageRead(messageId, actorId = 1) {
  const response = await apiClient.post(
    `/chat/messages/${messageId}/read/`,
    {},
    { headers: actorHeaders(actorId) }
  );
  return response.data;
}

export async function getReadStatus(conversationId, actorId = 1, signal) {
  const response = await apiClient.get(`/chat/conversations/${conversationId}/read-status/`, {
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function uploadMessageAttachment(messageId, file, actorId = 1, onProgress = null) {
  const contentBase64 = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });

  const response = await apiClient.post(
    `/chat/messages/${messageId}/attachments/`,
    {
      filename: file.name,
      mime_type: file.type || 'application/octet-stream',
      content_base64: contentBase64,
    },
    {
      headers: actorHeaders(actorId),
      onUploadProgress: (progressEvent) => {
        if (typeof onProgress === 'function' && progressEvent.total) {
          const pct = Math.min(
            100,
            Math.round((progressEvent.loaded * 100) / progressEvent.total)
          );
          onProgress(pct);
        }
      },
    }
  );
  return response.data;
}

export async function deleteMessageAttachment(attachmentId, actorId = 1) {
  await apiClient.delete(`/chat/attachments/${attachmentId}/`, {
    headers: actorHeaders(actorId),
  });
}

export async function searchChat(query, organizationId, actorId = 1, signal) {
  const response = await apiClient.get('/chat/search/', {
    params: { q: query, organization: organizationId || undefined },
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function togglePinMessage(messageId, actorId = 1) {
  const response = await apiClient.post(
    `/chat/messages/${messageId}/pin/`,
    {},
    { headers: actorHeaders(actorId) }
  );
  return response.data;
}

export async function listDiscussionThreads(conversationId, params = {}, actorId = 1, signal) {
  const response = await apiClient.get(`/chat/conversations/${conversationId}/threads/`, {
    params,
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}
