import { ApiError, resolveRoleFromHeader } from './organizationsStore.js';

/**
 * Resolves the acting membership ID safely.
 * Authenticated JWT identity (req.user) ALWAYS takes precedence over
 * X-TeamFlow-Actor-Id or ?actor_id= to prevent identity spoofing.
 */
export function resolveRequestActorId(req, { fallback = 1 } = {}) {
  if (req?.user) {
    const id = Number(req.user.membership_id);
    return Number.isInteger(id) && id > 0 ? id : null;
  }
  const raw = req?.headers?.['x-teamflow-actor-id'] ?? req?.query?.actor_id;
  if (raw !== undefined && String(raw).trim() !== '') {
    const num = Number(raw);
    if (Number.isInteger(num) && num > 0) return num;
  }
  return fallback;
}

/**
 * Resolves effective role safely. Authenticated JWT role ALWAYS wins.
 */
export function resolveRequestRole(req) {
  if (req?.user?.role) return req.user.role;
  return resolveRoleFromHeader(req?.headers?.['x-teamflow-role']);
}

/**
 * Asserts that an authenticated user belongs to the target organization.
 */
export function assertRequestOrgAccess(req, targetOrgId) {
  if (!req?.user || req.user.is_super_admin || targetOrgId == null || targetOrgId === '') return;
  const allowed = new Set();
  if (req.user.organization_id != null) allowed.add(Number(req.user.organization_id));
  for (const m of req.user.memberships || []) {
    if (m?.organization_id != null) allowed.add(Number(m.organization_id));
  }
  const numeric = Number(targetOrgId);
  if (!Number.isInteger(numeric) || !allowed.has(numeric)) {
    throw new ApiError(403, 'You do not have permission to access another organization.');
  }
}

/**
 * Shared WebSocket identity resolver matching whiteboardWs.js behavior:
 * verifies JWT ?token= when provided, forbids header/query spoofing in production.
 */
export function resolveWebSocketActorId(url, authStore = null) {
  const token = url.searchParams.get('token');
  if (token && authStore?.verifyAccessToken) {
    const user = authStore.verifyAccessToken(token);
    if (user?.membership_id) return Number(user.membership_id);
    return null;
  }
  if (process.env.NODE_ENV === 'production') {
    return null;
  }
  const rawActorId = url.searchParams.get('actor_id');
  return rawActorId && /^\d+$/.test(rawActorId) ? Number(rawActorId) : 1;
}
