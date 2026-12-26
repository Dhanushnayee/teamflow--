import { apiClient } from './api.js';
import { DEMO_ACTOR_ID } from '../utils/taskHelpers.js';

function headers(actorId = DEMO_ACTOR_ID) {
  return actorId ? { 'X-TeamFlow-Actor-Id': String(actorId) } : {};
}

// Metadata
export async function getMeetingMetadata(meetingId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/meetings/${meetingId}/metadata/`, { headers: headers(actorId), signal });
  return res.data;
}

export async function updateMeetingMetadata(meetingId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.patch(`/meetings/${meetingId}/metadata/`, payload, { headers: headers(actorId) });
  return res.data;
}

// Agenda
export async function listAgenda(meetingId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/meetings/${meetingId}/agenda/`, { headers: headers(actorId), signal });
  return res.data;
}

export async function addAgendaItem(meetingId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/meetings/${meetingId}/agenda/`, payload, { headers: headers(actorId) });
  return res.data;
}

export async function updateAgendaItem(itemId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.patch(`/meeting-agenda/${itemId}/`, payload, { headers: headers(actorId) });
  return res.data;
}

export async function deleteAgendaItem(itemId, actorId = DEMO_ACTOR_ID) {
  await apiClient.delete(`/meeting-agenda/${itemId}/`, { headers: headers(actorId) });
}

// Minutes
export async function listAllMinutes(params = {}, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get('/meeting-minutes/', { params, headers: headers(actorId), signal });
  return res.data;
}

export async function listMeetingMinutes(meetingId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/meetings/${meetingId}/minutes/`, { headers: headers(actorId), signal });
  return res.data;
}

export async function createMeetingMinutes(meetingId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/meetings/${meetingId}/minutes/`, payload, { headers: headers(actorId) });
  return res.data;
}

export async function updateMeetingMinutes(minutesId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.patch(`/meeting-minutes/${minutesId}/`, payload, { headers: headers(actorId) });
  return res.data;
}

export async function publishMeetingMinutes(minutesId, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/meeting-minutes/${minutesId}/publish/`, {}, { headers: headers(actorId) });
  return res.data;
}

// Decisions
export async function listDecisions(params = {}, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get('/decisions/', { params, headers: headers(actorId), signal });
  return res.data;
}

export async function createDecision(payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post('/decisions/', payload, { headers: headers(actorId) });
  return res.data;
}

export async function updateDecision(decisionId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.patch(`/decisions/${decisionId}/`, payload, { headers: headers(actorId) });
  return res.data;
}

export async function approveDecision(decisionId, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/decisions/${decisionId}/approve/`, {}, { headers: headers(actorId) });
  return res.data;
}

export async function rejectDecision(decisionId, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/decisions/${decisionId}/reject/`, {}, { headers: headers(actorId) });
  return res.data;
}

// Action Items
export async function listActionItems(meetingId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/meetings/${meetingId}/action-items/`, { headers: headers(actorId), signal });
  return res.data;
}

export async function createActionItem(meetingId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/meetings/${meetingId}/action-items/`, payload, { headers: headers(actorId) });
  return res.data;
}

export async function updateActionItem(itemId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.patch(`/meeting-action-items/${itemId}/`, payload, { headers: headers(actorId) });
  return res.data;
}

export async function createTaskFromActionItem(itemId, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/meeting-action-items/${itemId}/create-task/`, {}, { headers: headers(actorId) });
  return res.data;
}

// Attendance
export async function getAttendance(meetingId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/meetings/${meetingId}/attendance/`, { headers: headers(actorId), signal });
  return res.data;
}

export async function updateAttendance(meetingId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.patch(`/meetings/${meetingId}/attendance/`, payload, { headers: headers(actorId) });
  return res.data;
}

export async function exportAttendanceCsvFile(meetingId, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/meetings/${meetingId}/attendance/export/`, {
    headers: headers(actorId),
    responseType: 'blob',
  });
  const url = URL.createObjectURL(res.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = `meeting-${meetingId}-attendance.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Activity & Analytics
export async function listMeetingActivity(meetingId, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/meetings/${meetingId}/activity/`, { headers: headers(actorId), signal });
  return res.data;
}

export async function getMeetingAnalytics(params = {}, signal, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get('/meeting-analytics/', { params, headers: headers(actorId), signal });
  return res.data;
}
