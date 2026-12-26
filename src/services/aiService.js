import { apiClient } from './api.js';
import { DEMO_ACTOR_ID } from '../utils/taskHelpers.js';

function headers(actorId = DEMO_ACTOR_ID) {
  return actorId ? { 'X-TeamFlow-Actor-Id': String(actorId) } : {};
}

export async function getAiStatus(signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get('/ai/status/', { headers: headers(actorId), signal });
  return res.data;
}

// Conversations
export async function listAiConversations(params = {}, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get('/ai/conversations/', { params, headers: headers(actorId), signal });
  return res.data;
}

export async function createAiConversation(payload = {}, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post('/ai/conversations/', payload, { headers: headers(actorId) });
  return res.data;
}

export async function getAiConversation(conversationId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/ai/conversations/${conversationId}/`, {
    headers: headers(actorId),
    signal,
  });
  return res.data;
}

export async function updateAiConversation(conversationId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.patch(`/ai/conversations/${conversationId}/`, payload, {
    headers: headers(actorId),
  });
  return res.data;
}

export async function deleteAiConversation(conversationId, actorId = DEMO_ACTOR_ID) {
  await apiClient.delete(`/ai/conversations/${conversationId}/`, { headers: headers(actorId) });
}

export async function sendAiMessage(conversationId, content, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(
    `/ai/conversations/${conversationId}/messages/`,
    { content },
    { headers: headers(actorId), timeout: 65000 }
  );
  return res.data;
}

export async function streamAiMessage(
  conversationId,
  content,
  { onDelta, onDone, onError, signal, actorId = DEMO_ACTOR_ID } = {}
) {
  const response = await fetch(`/api/ai/conversations/${conversationId}/messages/stream/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...headers(actorId),
    },
    body: JSON.stringify({ content }),
    signal,
  });
  if (!response.ok || !response.body) {
    throw new Error('Unable to open AI response stream.');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split('\n\n');
    buffer = chunks.pop() || '';
    for (const chunk of chunks) {
      const eventLine = chunk.split('\n').find((l) => l.startsWith('event:'));
      const dataLine = chunk.split('\n').find((l) => l.startsWith('data:'));
      if (!dataLine) continue;
      const eventName = eventLine ? eventLine.slice(6).trim() : 'message';
      let parsed;
      try {
        parsed = JSON.parse(dataLine.slice(5).trim());
      } catch {
        continue;
      }
      if (eventName === 'delta' && parsed.text) onDelta?.(parsed.text);
      else if (eventName === 'done') onDone?.(parsed);
      else if (eventName === 'error') onError?.(new Error(parsed.message || 'AI streaming failed.'));
    }
  }
}

// Tasks
export async function getAiTaskSuggestions(signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get('/ai/tasks/suggestions/', { headers: headers(actorId), signal });
  return res.data;
}

export async function parseAiTask(prompt, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post('/ai/tasks/parse/', { prompt }, { headers: headers(actorId), timeout: 65000 });
  return res.data;
}

export async function previewAiTask(draft, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post('/ai/tasks/preview/', draft, { headers: headers(actorId) });
  return res.data;
}

export async function executeAiTask(preview, confirmed, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(
    '/ai/tasks/execute/',
    { preview, confirmed },
    { headers: headers(actorId) }
  );
  return res.data;
}

// Meetings
export async function summarizeMeetingWithAi(meetingId, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(
    `/ai/meetings/${meetingId}/summarize/`,
    {},
    { headers: headers(actorId), timeout: 65000 }
  );
  return res.data;
}

export async function generateAgendaWithAi(meetingId, topics = '', actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(
    `/ai/meetings/${meetingId}/agenda/`,
    { topics },
    { headers: headers(actorId), timeout: 65000 }
  );
  return res.data;
}

// Projects
export async function getAiProjectInsights(projectId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/ai/projects/${projectId}/insights/`, {
    headers: headers(actorId),
    signal,
  });
  return res.data;
}

export async function analyzeProjectWithAi(projectId, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(
    `/ai/projects/${projectId}/analyze/`,
    {},
    { headers: headers(actorId), timeout: 65000 }
  );
  return res.data;
}

// Workload
export async function getAiTeamInsights(teamId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/ai/teams/${teamId}/insights/`, {
    headers: headers(actorId),
    signal,
  });
  return res.data;
}

export async function getAiEmployeeWorkload(employeeId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/ai/employees/${employeeId}/workload-insights/`, {
    headers: headers(actorId),
    signal,
  });
  return res.data;
}

// Documents
export async function summarizeFileWithAi(fileId, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(
    `/ai/files/${fileId}/summarize/`,
    {},
    { headers: headers(actorId), timeout: 65000 }
  );
  return res.data;
}

export async function askFileWithAi(fileId, question, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(
    `/ai/files/${fileId}/ask/`,
    { question },
    { headers: headers(actorId), timeout: 65000 }
  );
  return res.data;
}

// Usage
export async function getAiUsage(signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get('/ai/usage/', { headers: headers(actorId), signal });
  return res.data;
}
