import { apiClient } from './api.js';
import { cleanSearchParams } from '../utils/searchHelpers.js';

function withActor(actorId, params = {}) {
  const config = { params: cleanSearchParams(params) };
  if (actorId) {
    config.headers = { 'X-TeamFlow-Actor-Id': String(actorId) };
  }
  return config;
}

export const searchService = {
  async globalSearch(params = {}, actorId = null) {
    const { data } = await apiClient.get('/search/', withActor(actorId, params));
    return data;
  },

  async searchAll(params = {}, actorId = null) {
    const { data } = await apiClient.get('/search/all/', withActor(actorId, params));
    return data;
  },

  async getSuggestions(params = {}, actorId = null) {
    const { data } = await apiClient.get('/search/suggestions/', withActor(actorId, params));
    return data;
  },

  async searchCategory(category, params = {}, actorId = null) {
    const { data } = await apiClient.get(`/search/${category}/`, withActor(actorId, params));
    return data;
  },

  async advancedTasks(params = {}, actorId = null) {
    const { data } = await apiClient.get('/search/advanced/tasks/', withActor(actorId, params));
    return data;
  },

  async advancedProjects(params = {}, actorId = null) {
    const { data } = await apiClient.get('/search/advanced/projects/', withActor(actorId, params));
    return data;
  },

  async advancedTeams(params = {}, actorId = null) {
    const { data } = await apiClient.get('/search/advanced/teams/', withActor(actorId, params));
    return data;
  },

  async advancedEmployees(params = {}, actorId = null) {
    const { data } = await apiClient.get('/search/advanced/employees/', withActor(actorId, params));
    return data;
  },

  async listSavedSearches(params = {}, actorId = null) {
    const { data } = await apiClient.get('/search/saved/', withActor(actorId, params));
    return data;
  },

  async createSavedSearch(payload, actorId = null) {
    const headers = actorId ? { 'X-TeamFlow-Actor-Id': String(actorId) } : undefined;
    const { data } = await apiClient.post('/search/saved/', payload, { headers });
    return data;
  },

  async updateSavedSearch(id, payload, actorId = null) {
    const headers = actorId ? { 'X-TeamFlow-Actor-Id': String(actorId) } : undefined;
    const { data } = await apiClient.patch(`/search/saved/${id}/`, payload, { headers });
    return data;
  },

  async deleteSavedSearch(id, actorId = null) {
    const headers = actorId ? { 'X-TeamFlow-Actor-Id': String(actorId) } : undefined;
    await apiClient.delete(`/search/saved/${id}/`, { headers });
  },

  async runSavedSearch(id, actorId = null) {
    const headers = actorId ? { 'X-TeamFlow-Actor-Id': String(actorId) } : undefined;
    const { data } = await apiClient.post(`/search/saved/${id}/run/`, {}, { headers });
    return data;
  },

  async listHistory(params = {}, actorId = null) {
    const { data } = await apiClient.get('/search/history/', withActor(actorId, params));
    return data;
  },

  async deleteHistoryItem(id, actorId = null) {
    const headers = actorId ? { 'X-TeamFlow-Actor-Id': String(actorId) } : undefined;
    await apiClient.delete(`/search/history/${id}/`, { headers });
  },

  async clearHistory(params = {}, actorId = null) {
    const config = withActor(actorId, params);
    const { data } = await apiClient.post('/search/history/clear/', {}, config);
    return data;
  },
};
