import { apiClient } from './api.js';

function actorHeaders(actorId) {
  return actorId ? { 'X-TeamFlow-Actor-Id': String(actorId) } : {};
}

export async function listCalendarEvents(params = {}, actorId = 1, signal) {
  const response = await apiClient.get('/calendar/events/', {
    params,
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function listMyEvents(params = {}, actorId = 1, signal) {
  const response = await apiClient.get('/calendar/my-events/', {
    params,
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function listTeamEvents(params = {}, actorId = 1, signal) {
  const response = await apiClient.get('/calendar/team-events/', {
    params,
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function listProjectEvents(params = {}, actorId = 1, signal) {
  const response = await apiClient.get('/calendar/project-events/', {
    params,
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function listOrganizationEvents(params = {}, actorId = 1, signal) {
  const response = await apiClient.get('/calendar/organization-events/', {
    params,
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function getCalendarEvent(eventId, actorId = 1, signal) {
  const response = await apiClient.get(`/calendar/events/${eventId}/`, {
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function createCalendarEvent(payload, actorId = 1) {
  const response = await apiClient.post('/calendar/events/', payload, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function updateCalendarEvent(eventId, payload, actorId = 1) {
  const response = await apiClient.patch(`/calendar/events/${eventId}/`, payload, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function deleteCalendarEvent(eventId, actorId = 1) {
  await apiClient.delete(`/calendar/events/${eventId}/`, {
    headers: actorHeaders(actorId),
  });
}

export async function listEventParticipants(eventId, actorId = 1, signal) {
  const response = await apiClient.get(`/calendar/events/${eventId}/participants/`, {
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function addEventParticipant(eventId, organizationMembershipId, actorId = 1) {
  const response = await apiClient.post(
    `/calendar/events/${eventId}/participants/`,
    { organization_membership: organizationMembershipId },
    { headers: actorHeaders(actorId) }
  );
  return response.data;
}

export async function updateEventParticipant(eventId, participantId, payload, actorId = 1) {
  const response = await apiClient.patch(
    `/calendar/events/${eventId}/participants/${participantId}/`,
    payload,
    { headers: actorHeaders(actorId) }
  );
  return response.data;
}

export async function removeEventParticipant(eventId, participantId, actorId = 1) {
  await apiClient.delete(`/calendar/events/${eventId}/participants/${participantId}/`, {
    headers: actorHeaders(actorId),
  });
}

export async function listMeetings(params = {}, actorId = 1, signal) {
  const response = await apiClient.get('/meetings/', {
    params,
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function createMeeting(payload, actorId = 1) {
  const response = await apiClient.post('/meetings/', payload, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function acceptMeeting(meetingId, actorId = 1) {
  const response = await apiClient.post(`/meetings/${meetingId}/accept/`, {}, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function declineMeeting(meetingId, actorId = 1) {
  const response = await apiClient.post(`/meetings/${meetingId}/decline/`, {}, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function tentativeMeeting(meetingId, actorId = 1) {
  const response = await apiClient.post(`/meetings/${meetingId}/tentative/`, {}, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function cancelMeeting(meetingId, actorId = 1) {
  const response = await apiClient.post(`/meetings/${meetingId}/cancel/`, {}, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function rescheduleMeeting(meetingId, startDatetime, endDatetime, actorId = 1) {
  const response = await apiClient.post(
    `/meetings/${meetingId}/reschedule/`,
    { start_datetime: startDatetime, end_datetime: endDatetime },
    { headers: actorHeaders(actorId) }
  );
  return response.data;
}

export async function listReminders(actorId = 1, signal) {
  const response = await apiClient.get('/calendar/reminders/', {
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}

export async function createReminder(payload, actorId = 1) {
  const response = await apiClient.post('/calendar/reminders/', payload, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function updateReminder(reminderId, payload, actorId = 1) {
  const response = await apiClient.patch(`/calendar/reminders/${reminderId}/`, payload, {
    headers: actorHeaders(actorId),
  });
  return response.data;
}

export async function deleteReminder(reminderId, actorId = 1) {
  await apiClient.delete(`/calendar/reminders/${reminderId}/`, {
    headers: actorHeaders(actorId),
  });
}

export async function searchCalendar(query, organizationId, actorId = 1, signal) {
  const response = await apiClient.get('/calendar/search/', {
    params: { q: query, organization: organizationId || undefined },
    headers: actorHeaders(actorId),
    signal,
  });
  return response.data;
}
