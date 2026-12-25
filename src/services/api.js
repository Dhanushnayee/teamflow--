import axios from 'axios';
import { normalizeHealthResponse } from '../utils/healthFormatter.js';
import { attachAuthInterceptors } from './authService.js';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';

export const apiClient = axios.create({
  baseURL,
  timeout: 10000,
  withCredentials: true,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
});

// Automatically attach in-memory Bearer JWT and handle single-flight 401 refresh
attachAuthInterceptors(apiClient);

export function getNetworkErrorMessage(error, fallback = 'Unable to reach TeamFlow API.') {
  if (error?.code === 'ECONNABORTED') {
    return 'The request timed out. Please check your connection and try again.';
  }
  if (!error?.response) {
    return 'Network error. Please verify your internet connection and retry.';
  }
  const serverMsg = error.response?.data?.message || error.response?.data?.detail;
  if (typeof serverMsg === 'string' && serverMsg.trim()) {
    return serverMsg.trim();
  }
  return fallback;
}

export async function fetchHealthStatus(signal) {
  const startedAt = performance.now();
  const response = await apiClient.get('/health/', { signal });
  const latencyMs = performance.now() - startedAt;

  return {
    ...normalizeHealthResponse(response.data, response.status),
    latencyMs,
    checkedAt: new Date(),
  };
}

export async function fetchReadinessStatus(signal) {
  const response = await apiClient.get('/health/ready/', { signal });
  return response.data;
}
