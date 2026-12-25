import { apiClient } from './api.js';

/**
 * API service prepared for future Django REST dashboard endpoints.
 * Phase 3 renders mock data from src/data/dashboardData.js until the
 * backend dashboard aggregation routes are implemented.
 */
export async function fetchDashboardOverview(params = {}, signal) {
  const response = await apiClient.get('/dashboard/overview/', {
    params,
    signal,
  });
  return response.data;
}
