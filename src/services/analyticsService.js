import { apiClient } from './api.js';
import { buildQueryParams } from '../utils/analyticsHelpers.js';

function actorHeaders(actorId) {
  return actorId ? { 'X-TeamFlow-Actor-Id': String(actorId) } : {};
}

export async function getOverviewAnalytics(filters = {}, actorId = 1, signal) {
  const res = await apiClient.get('/analytics/overview/', {
    params: buildQueryParams(filters),
    headers: actorHeaders(actorId),
    signal,
  });
  return res.data;
}

export async function getProjectAnalytics(filters = {}, actorId = 1, signal) {
  const res = await apiClient.get('/analytics/projects/', {
    params: buildQueryParams(filters),
    headers: actorHeaders(actorId),
    signal,
  });
  return res.data;
}

export async function getTaskAnalytics(filters = {}, actorId = 1, signal) {
  const res = await apiClient.get('/analytics/tasks/', {
    params: buildQueryParams(filters),
    headers: actorHeaders(actorId),
    signal,
  });
  return res.data;
}

export async function getTeamAnalytics(filters = {}, actorId = 1, signal) {
  const res = await apiClient.get('/analytics/teams/', {
    params: buildQueryParams(filters),
    headers: actorHeaders(actorId),
    signal,
  });
  return res.data;
}

export async function getEmployeeAnalytics(filters = {}, actorId = 1, signal) {
  const res = await apiClient.get('/analytics/employees/', {
    params: buildQueryParams(filters),
    headers: actorHeaders(actorId),
    signal,
  });
  return res.data;
}

export async function getEmployeeDetailAnalytics(employeeId, filters = {}, actorId = 1, signal) {
  const res = await apiClient.get(`/analytics/employees/${employeeId}/`, {
    params: buildQueryParams(filters),
    headers: actorHeaders(actorId),
    signal,
  });
  return res.data;
}

export async function getTimeTrackingAnalytics(filters = {}, actorId = 1, signal) {
  const res = await apiClient.get('/analytics/time-tracking/', {
    params: buildQueryParams(filters),
    headers: actorHeaders(actorId),
    signal,
  });
  return res.data;
}

export async function getActivityAnalytics(filters = {}, actorId = 1, signal) {
  const res = await apiClient.get('/analytics/activity/', {
    params: buildQueryParams(filters),
    headers: actorHeaders(actorId),
    signal,
  });
  return res.data;
}

export async function listReports(filters = {}, actorId = 1, signal) {
  const res = await apiClient.get('/reports/', {
    params: buildQueryParams(filters),
    headers: actorHeaders(actorId),
    signal,
  });
  return res.data;
}

export async function generateReport(payload, actorId = 1) {
  const res = await apiClient.post('/reports/generate/', payload, {
    headers: actorHeaders(actorId),
  });
  return res.data;
}

export async function getReportDetail(reportId, actorId = 1, signal) {
  const res = await apiClient.get(`/reports/${reportId}/`, {
    headers: actorHeaders(actorId),
    signal,
  });
  return res.data;
}

export async function downloadReportFile(reportId, fallbackName = 'teamflow_report.csv', actorId = 1) {
  const res = await apiClient.get(`/reports/${reportId}/download/`, {
    headers: actorHeaders(actorId),
    responseType: 'blob',
  });
  const blobUrl = window.URL.createObjectURL(res.data);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  const cd = res.headers?.['content-disposition'] || '';
  const match = cd.match(/filename="?([^"]+)"?/i);
  anchor.download = match ? match[1] : fallbackName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1500);
}
