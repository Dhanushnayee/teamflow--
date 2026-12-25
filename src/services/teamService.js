import { apiClient } from './api.js';

export async function getTeamsOverview(organizationId, signal) {
  const response = await apiClient.get('/teams/overview/', {
    params: organizationId ? { organization: organizationId } : {},
    signal,
  });
  return response.data;
}

export async function listTeams(params = {}, signal) {
  const response = await apiClient.get('/teams/', { params, signal });
  return response.data;
}

export async function getTeam(teamId, signal) {
  const response = await apiClient.get(`/teams/${teamId}/`, { signal });
  return response.data;
}

export async function createTeam(payload) {
  const response = await apiClient.post('/teams/', payload);
  return response.data;
}

export async function updateTeam(teamId, payload) {
  const response = await apiClient.patch(`/teams/${teamId}/`, payload);
  return response.data;
}

export async function deleteTeam(teamId) {
  await apiClient.delete(`/teams/${teamId}/`);
}

export async function listTeamMembers(teamId, params = {}, signal) {
  const response = await apiClient.get(`/teams/${teamId}/members/`, {
    params,
    signal,
  });
  return response.data;
}

export async function listAllTeamMemberships(params = {}, signal) {
  const response = await apiClient.get('/teams/memberships/', {
    params,
    signal,
  });
  return response.data;
}

export async function addTeamMember(teamId, payload) {
  const response = await apiClient.post(`/teams/${teamId}/members/`, payload);
  return response.data;
}

export async function updateTeamMember(teamId, memberId, payload) {
  const response = await apiClient.patch(
    `/teams/${teamId}/members/${memberId}/`,
    payload
  );
  return response.data;
}

export async function removeTeamMember(teamId, memberId) {
  await apiClient.delete(`/teams/${teamId}/members/${memberId}/`);
}

export async function assignTeamLeader(teamId, leaderId) {
  const response = await apiClient.patch(`/teams/${teamId}/leader/`, {
    leader: leaderId ?? null,
  });
  return response.data;
}

export async function getTeamStatistics(teamId, signal) {
  const response = await apiClient.get(`/teams/${teamId}/statistics/`, {
    signal,
  });
  return response.data;
}

export async function getTeamWorkload(teamId, signal) {
  const response = await apiClient.get(`/teams/${teamId}/workload/`, {
    signal,
  });
  return response.data;
}
