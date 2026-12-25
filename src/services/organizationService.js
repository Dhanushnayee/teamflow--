import { apiClient } from './api.js';

export async function listOrganizations(params = {}, signal) {
  const response = await apiClient.get('/organizations/', { params, signal });
  return response.data;
}

export async function getOrganization(orgId, signal) {
  const response = await apiClient.get(`/organizations/${orgId}/`, { signal });
  return response.data;
}

export async function createOrganization(payload) {
  const response = await apiClient.post('/organizations/', payload);
  return response.data;
}

export async function updateOrganization(orgId, payload) {
  const response = await apiClient.patch(`/organizations/${orgId}/`, payload);
  return response.data;
}

export async function deleteOrganization(orgId) {
  await apiClient.delete(`/organizations/${orgId}/`);
}

export async function listOrganizationEmployees(orgId, params = {}, signal) {
  const response = await apiClient.get(`/organizations/${orgId}/employees/`, {
    params,
    signal,
  });
  return response.data;
}

export async function getOrganizationEmployee(orgId, employeeId, signal) {
  const response = await apiClient.get(
    `/organizations/${orgId}/employees/${employeeId}/`,
    { signal }
  );
  return response.data;
}

export async function createOrganizationEmployee(orgId, payload) {
  const response = await apiClient.post(
    `/organizations/${orgId}/employees/`,
    payload
  );
  return response.data;
}

export async function updateOrganizationEmployee(orgId, employeeId, payload) {
  const response = await apiClient.patch(
    `/organizations/${orgId}/employees/${employeeId}/`,
    payload
  );
  return response.data;
}

export async function deleteOrganizationEmployee(orgId, employeeId) {
  await apiClient.delete(`/organizations/${orgId}/employees/${employeeId}/`);
}

export async function getOrganizationStatistics(orgId, signal) {
  const response = await apiClient.get(`/organizations/${orgId}/statistics/`, {
    signal,
  });
  return response.data;
}

export function extractApiErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  const data = error?.response?.data;
  if (data?.message) return data.message;
  if (data?.detail) return data.detail;
  if (error?.message) return error.message;
  return fallback;
}

export function extractApiFieldErrors(error) {
  const data = error?.response?.data;
  if (data?.errors && typeof data.errors === 'object') {
    return data.errors;
  }
  return {};
}
