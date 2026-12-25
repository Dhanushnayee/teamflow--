import { apiClient } from './api.js';

export async function getProjectsStatistics(organizationId, signal) {
  const response = await apiClient.get('/projects/statistics/', {
    params: organizationId ? { organization: organizationId } : {},
    signal,
  });
  return response.data;
}

export async function listProjects(params = {}, signal) {
  const response = await apiClient.get('/projects/', { params, signal });
  return response.data;
}

export async function getProject(projectId, signal) {
  const response = await apiClient.get(`/projects/${projectId}/`, { signal });
  return response.data;
}

export async function createProject(payload) {
  const response = await apiClient.post('/projects/', payload);
  return response.data;
}

export async function updateProject(projectId, payload) {
  const response = await apiClient.patch(`/projects/${projectId}/`, payload);
  return response.data;
}

export async function deleteProject(projectId) {
  await apiClient.delete(`/projects/${projectId}/`);
}

export async function listProjectMembers(projectId, params = {}, signal) {
  const response = await apiClient.get(`/projects/${projectId}/members/`, {
    params,
    signal,
  });
  return response.data;
}

export async function addProjectMember(projectId, payload) {
  const response = await apiClient.post(`/projects/${projectId}/members/`, payload);
  return response.data;
}

export async function updateProjectMember(projectId, memberId, payload) {
  const response = await apiClient.patch(
    `/projects/${projectId}/members/${memberId}/`,
    payload
  );
  return response.data;
}

export async function removeProjectMember(projectId, memberId) {
  await apiClient.delete(`/projects/${projectId}/members/${memberId}/`);
}

export async function listProjectMilestones(projectId, signal) {
  const response = await apiClient.get(`/projects/${projectId}/milestones/`, {
    signal,
  });
  return response.data;
}

export async function listAllMilestones(organizationId, signal) {
  const response = await apiClient.get('/projects/milestones/', {
    params: organizationId ? { organization: organizationId } : {},
    signal,
  });
  return response.data;
}

export async function createProjectMilestone(projectId, payload) {
  const response = await apiClient.post(`/projects/${projectId}/milestones/`, payload);
  return response.data;
}

export async function updateMilestone(milestoneId, payload) {
  const response = await apiClient.patch(`/milestones/${milestoneId}/`, payload);
  return response.data;
}

export async function deleteMilestone(milestoneId) {
  await apiClient.delete(`/milestones/${milestoneId}/`);
}

export async function getProjectActivities(projectId, signal) {
  const response = await apiClient.get(`/projects/${projectId}/activities/`, {
    signal,
  });
  return response.data;
}

export async function getProjectProgress(projectId, signal) {
  const response = await apiClient.get(`/projects/${projectId}/progress/`, {
    signal,
  });
  return response.data;
}
