import axios from 'axios';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';

// In-memory access token ONLY — NEVER persisted to localStorage or sessionStorage.
let memoryAccessToken = null;
let onSessionExpiredCallback = null;
let refreshPromise = null;

export function setAccessToken(token) {
  memoryAccessToken = token ? String(token) : null;
}

export function getAccessToken() {
  return memoryAccessToken;
}

export function clearAccessToken() {
  memoryAccessToken = null;
}

export function setOnSessionExpired(callback) {
  onSessionExpiredCallback = typeof callback === 'function' ? callback : null;
}

export const authClient = axios.create({
  baseURL,
  timeout: 25000,
  withCredentials: true,
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'X-Requested-With': 'TeamFlow-App',
  },
});

/**
 * Single-flight refresh call using the HttpOnly refresh cookie.
 * Prevents duplicate concurrent refresh rotations and infinite loops.
 */
export async function refreshAccessToken({ silent = false } = {}) {
  if (refreshPromise) return refreshPromise;
  refreshPromise = authClient
    .post('/auth/refresh/', {})
    .then((res) => {
      const nextToken = res.data?.access_token || null;
      setAccessToken(nextToken);
      return res.data;
    })
    .catch((err) => {
      clearAccessToken();
      if (!silent && onSessionExpiredCallback) onSessionExpiredCallback();
      throw err;
    })
    .finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
}

export function attachAuthInterceptors(axiosInstance) {
  axiosInstance.defaults.withCredentials = true;

  axiosInstance.interceptors.request.use((config) => {
    const token = getAccessToken();
    config.headers = config.headers || {};
    config.headers['X-Requested-With'] = 'TeamFlow-App';
    if (token && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  });

  axiosInstance.interceptors.response.use(
    (response) => response,
    async (error) => {
      const original = error?.config;
      const status = error?.response?.status;
      const url = String(original?.url || '');

      const isAuthEndpoint =
        url.includes('/auth/login') ||
        url.includes('/auth/register') ||
        url.includes('/auth/refresh') ||
        url.includes('/auth/logout') ||
        url.includes('/auth/demo-login');

      if (status !== 401 || !original || original._retry || isAuthEndpoint) {
        return Promise.reject(error);
      }

      original._retry = true;
      try {
        const refreshed = await refreshAccessToken();
        if (refreshed?.access_token) {
          original.headers = original.headers || {};
          original.headers.Authorization = `Bearer ${refreshed.access_token}`;
          return axiosInstance(original);
        }
      } catch {
        return Promise.reject(error);
      }
      return Promise.reject(error);
    }
  );
}

attachAuthInterceptors(authClient);

export async function getDemoConfig() {
  const res = await authClient.get('/auth/demo-config/');
  return res.data;
}

export async function registerUser(payload) {
  const res = await authClient.post('/auth/register/', payload);
  return res.data;
}

export async function loginUser(payload) {
  const res = await authClient.post('/auth/login/', payload);
  if (res.data?.access_token) {
    setAccessToken(res.data.access_token);
  }
  return res.data;
}

export async function demoLoginUser(roleKey) {
  const res = await authClient.post('/auth/demo-login/', { role: roleKey });
  if (res.data?.access_token) {
    setAccessToken(res.data.access_token);
  }
  return res.data;
}

export async function logoutUser() {
  try {
    await authClient.post('/auth/logout/', {});
  } finally {
    clearAccessToken();
  }
}

export async function logoutAllDevices() {
  try {
    const res = await authClient.post('/auth/logout-all/', {});
    return res.data;
  } finally {
    clearAccessToken();
  }
}

export async function fetchCurrentUser() {
  const res = await authClient.get('/auth/me/');
  return res.data?.user || null;
}

export async function updateCurrentUser(payload) {
  const res = await authClient.patch('/auth/me/', payload);
  return res.data?.user || null;
}

export async function verifyEmailToken(token) {
  const res = await authClient.post('/auth/verify-email/', { token });
  return res.data;
}

export async function resendVerificationEmail(email) {
  const res = await authClient.post('/auth/resend-verification/', { email });
  return res.data;
}

export async function requestOtpCode(email, purpose = 'email_verification') {
  const res = await authClient.post('/auth/otp/request/', { email, purpose });
  return res.data;
}

export async function resendOtpCode(email, purpose = 'email_verification') {
  const res = await authClient.post('/auth/otp/resend/', { email, purpose });
  return res.data;
}

export async function verifyOtpCode(email, code, purpose = 'email_verification') {
  const res = await authClient.post('/auth/otp/verify/', { email, code, purpose });
  return res.data;
}

export async function requestPasswordReset(email) {
  const res = await authClient.post('/auth/forgot-password/', { email });
  return res.data;
}

export async function resetPassword(payload) {
  const res = await authClient.post('/auth/reset-password/', payload);
  return res.data;
}

export async function changePassword(payload) {
  const res = await authClient.post('/auth/change-password/', payload);
  clearAccessToken();
  return res.data;
}

export async function listActiveSessions() {
  const res = await authClient.get('/auth/sessions/');
  return res.data?.results || [];
}

export async function revokeActiveSession(sessionId) {
  const res = await authClient.delete(`/auth/sessions/${sessionId}/`);
  return res.data;
}

export async function listSecurityAuditLogs() {
  const res = await authClient.get('/auth/audit-logs/');
  return res.data?.results || [];
}

export async function deactivateMyAccount() {
  const res = await authClient.post('/auth/deactivate/', {});
  clearAccessToken();
  return res.data;
}

export async function deleteMyAccount(payload) {
  const res = await authClient.post('/auth/delete-account/', payload);
  clearAccessToken();
  return res.data;
}
