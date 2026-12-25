import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApiError, getPermissionsForRole } from './organizationsStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_AUTH_FILE = path.resolve(__dirname, '..', 'data', 'auth.store.json');

export const REFRESH_COOKIE_NAME = 'tf_refresh_token';
export const ACCESS_TOKEN_TTL_SEC = Number(process.env.JWT_ACCESS_TTL_SECONDS || 15 * 60); // 15m
export const REFRESH_TOKEN_TTL_SEC = Number(process.env.JWT_REFRESH_TTL_DAYS || 7) * 86400; // 7d
export const REMEMBER_ME_TTL_SEC = 30 * 86400; // 30d
export const VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24h
export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1h
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15m

export const ROLE_RANK = {
  guest: 10,
  employee: 20,
  team_leader: 30,
  manager: 40,
  project_manager: 40,
  organization_admin: 50,
  organization_owner: 60,
  super_admin: 70,
};

export const ROLE_LABELS = {
  super_admin: 'Super Admin',
  organization_owner: 'Organization Owner',
  organization_admin: 'Organization Admin',
  manager: 'Manager',
  project_manager: 'Project Manager',
  team_leader: 'Team Leader',
  employee: 'Employee',
  guest: 'Guest / Viewer',
};

const VALID_ROLES = new Set(Object.keys(ROLE_RANK));

const DEMO_ACCOUNT_SPECS = [
  {
    key: 'admin',
    label: 'Demo Admin',
    username: 'alex.rivera',
    email: 'alex.rivera@teamflow.local',
    full_name: 'Alex Rivera',
    role: 'organization_admin',
    membership_id: 1,
    organization_id: 1,
    job_title: 'Head of Operations',
  },
  {
    key: 'manager',
    label: 'Demo Manager',
    username: 'rohan.kulkarni',
    email: 'rohan.k@teamflow.local',
    full_name: 'Rohan Kulkarni',
    role: 'project_manager',
    membership_id: 7,
    organization_id: 1,
    job_title: 'Technical Project Manager',
  },
  {
    key: 'employee',
    label: 'Demo Employee',
    username: 'david.patel',
    email: 'david.patel@teamflow.local',
    full_name: 'David Patel',
    role: 'employee',
    membership_id: 5,
    organization_id: 1,
    job_title: 'QA Automation Lead',
  },
];

// Ephemeral process-local signing secret fallback (never written to files or .env.example)
const globalState = globalThis;
if (!globalState.__teamflowJwtSigningSecret) {
  globalState.__teamflowJwtSigningSecret = crypto.randomBytes(48).toString('hex');
}

function getJwtSecret() {
  return String(
    process.env.JWT_SECRET_KEY ||
      process.env.DJANGO_SECRET_KEY ||
      globalState.__teamflowJwtSigningSecret
  );
}

function parseBooleanEnv(value) {
  const raw = String(value ?? '').trim().toLowerCase();
  if (raw === '') return null;
  if (['false', '0', 'no', 'off'].includes(raw)) return false;
  if (['true', '1', 'yes', 'on'].includes(raw)) return true;
  return null;
}

export function isDemoModeEnabled() {
  const explicit = parseBooleanEnv(process.env.DEMO_ACCOUNT_ENABLED);
  if (explicit !== null) return explicit;
  const legacy = parseBooleanEnv(process.env.DEMO_MODE);
  if (legacy !== null) return legacy;
  // Enabled by default in both development and production unless explicitly disabled.
  return true;
}

export function isEmailVerificationRequired() {
  return String(process.env.AUTH_REQUIRE_EMAIL_VERIFICATION || 'False').trim().toLowerCase() === 'true';
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(str) {
  const normalized = String(str).replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

export function signJwt(payload, expiresInSec, secret = getJwtSecret()) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(
    JSON.stringify({
      ...payload,
      jti: payload.jti || crypto.randomUUID(),
      iat: now,
      exp: now + expiresInSec,
    })
  );
  const data = `${header}.${body}`;
  const sig = base64UrlEncode(crypto.createHmac('sha256', secret).update(data).digest());
  return `${data}.${sig}`;
}

export function verifyJwt(token, expectedType = 'access', secret = getJwtSecret()) {
  if (!token || typeof token !== 'string') return { valid: false, reason: 'missing_token' };
  const parts = token.split('.');
  if (parts.length !== 3) return { valid: false, reason: 'malformed_token' };
  const [headerB64, bodyB64, sigB64] = parts;
  let header;
  let payload;
  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString('utf8'));
    payload = JSON.parse(base64UrlDecode(bodyB64).toString('utf8'));
  } catch {
    return { valid: false, reason: 'invalid_encoding' };
  }
  if (header?.alg !== 'HS256') return { valid: false, reason: 'invalid_algorithm' };

  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', secret).update(`${headerB64}.${bodyB64}`).digest()
  );
  const a = Buffer.from(sigB64, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'invalid_signature' };
  }
  const now = Math.floor(Date.now() / 1000);
  if (!payload?.exp || payload.exp <= now) {
    return { valid: false, reason: 'token_expired' };
  }
  if (expectedType && payload.type !== expectedType) {
    return { valid: false, reason: 'invalid_token_type' };
  }
  return { valid: true, payload };
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!password || !storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexHash] = parts;
  const candidate = crypto.scryptSync(String(password), salt, 64);
  const expected = Buffer.from(hexHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function sha256(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest('hex');
}

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function normalizeUsername(value) {
  return String(value || '').trim().toLowerCase();
}

export function validatePasswordStrength(password) {
  const raw = String(password || '');
  const errors = [];
  if (raw.length < 8) errors.push('Password must be at least 8 characters long.');
  if (!/[A-Z]/.test(raw)) errors.push('Password must include at least one uppercase letter.');
  if (!/[a-z]/.test(raw)) errors.push('Password must include at least one lowercase letter.');
  if (!/[0-9]/.test(raw)) errors.push('Password must include at least one number.');
  if (!/[^A-Za-z0-9]/.test(raw)) errors.push('Password must include at least one special character.');
  return errors;
}

export function roleAtLeast(role, requiredRole) {
  return (ROLE_RANK[role] || 0) >= (ROLE_RANK[requiredRole] || 999);
}

function emptyState() {
  return {
    nextUserId: 1,
    nextSessionId: 1,
    nextTokenId: 1,
    nextAuditId: 1,
    users: [],
    sessions: [],
    verificationTokens: [],
    passwordResetTokens: [],
    auditLogs: [],
  };
}

function sanitizeUser(user, membership = null, memberships = [], organizationName = '') {
  const effectiveRole = user.is_super_admin
    ? 'super_admin'
    : membership?.role || user.default_role || 'employee';
  const permissions = getPermissionsForRole(effectiveRole);
  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    username: user.username,
    role: effectiveRole,
    role_label: ROLE_LABELS[effectiveRole] || effectiveRole,
    permissions,
    is_super_admin: Boolean(user.is_super_admin),
    is_verified: Boolean(user.is_verified),
    is_active: Boolean(user.is_active),
    is_demo: Boolean(user.is_demo),
    organization_id: membership?.organization ?? user.organization_id ?? null,
    organization_name: organizationName || membership?.organization_name || '',
    membership_id: membership?.id ?? user.membership_id ?? null,
    memberships: Array.isArray(memberships) ? memberships : [],
    job_title: membership?.job_title || user.job_title || '',
    department: membership?.department || user.department || '',
    created_at: user.created_at,
    last_login_at: user.last_login_at || null,
  };
}

export function createAuthStore(
  organizationsStore,
  { filePath = DEFAULT_AUTH_FILE, persist = true, jwtSecret = null } = {}
) {
  const getSecret = () => jwtSecret || getJwtSecret();

  function load() {
    if (persist && fs.existsSync(filePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (parsed && Array.isArray(parsed.users)) {
          return { ...emptyState(), ...parsed };
        }
      } catch {
        // Recover with empty state + demo seed
      }
    }
    return emptyState();
  }

  let state = load();

  function save() {
    if (!persist) return;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf8');
  }

  function recordAudit({ userId = null, actorId = null, organizationId = null, action, ipAddress = '', metadata = {} }) {
    state.auditLogs.unshift({
      id: state.nextAuditId++,
      user_id: userId,
      actor_id: actorId ?? userId,
      organization_id: organizationId,
      action,
      ip_address: String(ipAddress || '').slice(0, 64),
      metadata,
      created_at: new Date().toISOString(),
    });
    if (state.auditLogs.length > 2000) {
      state.auditLogs.length = 2000;
    }
  }

  function findMembershipsForUser(user) {
    if (!organizationsStore) return [];
    const results = [];
    const seen = new Set();
    try {
      const orgs = organizationsStore.listOrganizations().results || [];
      for (const org of orgs) {
        const members = organizationsStore.getRawMembersByOrganization(org.id) || [];
        const match =
          (user.organization_id === org.id && user.membership_id
            ? members.find((m) => m.id === user.membership_id)
            : null) ||
          members.find((m) => normalizeEmail(m.email) === normalizeEmail(user.email));
        if (match && !seen.has(match.id)) {
          seen.add(match.id);
          const role = user.is_super_admin ? 'super_admin' : match.role;
          results.push({
            id: match.id,
            organization_id: org.id,
            organization_name: org.name,
            role,
            role_label: ROLE_LABELS[role] || role,
            permissions: getPermissionsForRole(role),
            job_title: match.job_title || '',
            department: match.department || '',
          });
        }
      }
    } catch {
      return [];
    }
    return results;
  }

  function findMembershipForUser(user) {
    if (!organizationsStore) return null;
    try {
      const orgs = organizationsStore.listOrganizations().results || [];
      if (user.organization_id) {
        const members = organizationsStore.getRawMembersByOrganization(user.organization_id) || [];
        const byId = user.membership_id
          ? members.find((m) => m.id === user.membership_id)
          : null;
        if (byId) return byId;
        const byEmail = members.find((m) => normalizeEmail(m.email) === normalizeEmail(user.email));
        if (byEmail) return byEmail;
      }
      for (const org of orgs) {
        const members = organizationsStore.getRawMembersByOrganization(org.id) || [];
        const match = members.find((m) => normalizeEmail(m.email) === normalizeEmail(user.email));
        if (match) return match;
      }
    } catch {
      return null;
    }
    return null;
  }

  function buildSanitizedUser(user, membership = null) {
    const resolvedMembership = membership || findMembershipForUser(user);
    const memberships = findMembershipsForUser(user);
    const orgId = resolvedMembership?.organization ?? user.organization_id ?? null;
    const orgName =
      memberships.find((m) => m.organization_id === orgId)?.organization_name || '';
    return sanitizeUser(user, resolvedMembership, memberships, orgName);
  }

  function ensureDemoUsers() {
    if (!isDemoModeEnabled()) return;
    let changed = false;
    for (const spec of DEMO_ACCOUNT_SPECS) {
      const existing = state.users.find(
        (u) => normalizeEmail(u.email) === normalizeEmail(spec.email)
      );
      if (!existing) {
        // Assign an unreachable CSPRNG password hash — demo login uses dedicated /demo-login endpoint only
        const unreachableHash = hashPassword(crypto.randomBytes(32).toString('hex'));
        state.users.push({
          id: state.nextUserId++,
          full_name: spec.full_name,
          email: normalizeEmail(spec.email),
          username: normalizeUsername(spec.username),
          password_hash: unreachableHash,
          default_role: spec.role,
          is_super_admin: false,
          is_verified: true,
          is_active: true,
          is_demo: true,
          demo_key: spec.key,
          organization_id: spec.organization_id,
          membership_id: spec.membership_id,
          job_title: spec.job_title,
          department: '',
          failed_login_attempts: 0,
          locked_until: null,
          last_login_at: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
        changed = true;
      } else if (existing.is_demo) {
        if (
          existing.demo_key !== spec.key ||
          !existing.is_verified ||
          !existing.is_active ||
          existing.is_super_admin
        ) {
          existing.demo_key = spec.key;
          existing.is_verified = true;
          existing.is_active = true;
          existing.is_super_admin = false;
          existing.updated_at = new Date().toISOString();
          changed = true;
        }
      }
    }
    if (changed) save();
  }

  ensureDemoUsers();

  function issueSessionTokens(user, { rememberMe = false, userAgent = '', ipAddress = '', familyId = null } = {}) {
    const ttlSec = rememberMe ? REMEMBER_ME_TTL_SEC : REFRESH_TOKEN_TTL_SEC;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlSec * 1000).toISOString();
    const membership = findMembershipForUser(user);
    const effectiveRole = user.is_super_admin
      ? 'super_admin'
      : membership?.role || user.default_role || 'employee';
    const sessionFamily = familyId || crypto.randomUUID();
    const refreshJti = crypto.randomUUID();

    const accessToken = signJwt(
      {
        type: 'access',
        sub: String(user.id),
        email: user.email,
        username: user.username,
        role: effectiveRole,
        org_id: membership?.organization ?? user.organization_id ?? null,
        membership_id: membership?.id ?? user.membership_id ?? null,
        is_verified: Boolean(user.is_verified),
        is_demo: Boolean(user.is_demo),
        fam: sessionFamily,
      },
      ACCESS_TOKEN_TTL_SEC,
      getSecret()
    );

    const refreshToken = signJwt(
      {
        type: 'refresh',
        sub: String(user.id),
        jti: refreshJti,
        fam: sessionFamily,
        rm: Boolean(rememberMe),
      },
      ttlSec,
      getSecret()
    );

    const session = {
      id: state.nextSessionId++,
      user_id: user.id,
      family_id: sessionFamily,
      jti: refreshJti,
      token_hash: sha256(refreshToken),
      remember_me: Boolean(rememberMe),
      user_agent: String(userAgent || '').slice(0, 255),
      ip_address: String(ipAddress || '').slice(0, 64),
      created_at: now.toISOString(),
      last_used_at: now.toISOString(),
      expires_at: expiresAt,
      revoked_at: null,
      replaced_by_jti: null,
    };
    state.sessions.unshift(session);
    save();

    return {
      accessToken,
      refreshToken,
      refreshTtlSec: ttlSec,
      expiresIn: ACCESS_TOKEN_TTL_SEC,
      sessionId: session.id,
      user: buildSanitizedUser(user, membership),
    };
  }

  function revokeSessionFamily(familyId, reason = 'revoked') {
    const now = new Date().toISOString();
    let count = 0;
    for (const s of state.sessions) {
      if (s.family_id === familyId && !s.revoked_at) {
        s.revoked_at = now;
        s.revoke_reason = reason;
        count += 1;
      }
    }
    return count;
  }

  function revokeAllUserSessions(userId, exceptSessionId = null) {
    const now = new Date().toISOString();
    let count = 0;
    for (const s of state.sessions) {
      if (s.user_id === userId && !s.revoked_at && s.id !== exceptSessionId) {
        s.revoked_at = now;
        count += 1;
      }
    }
    return count;
  }

  function createEmailVerificationToken(userId) {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const now = new Date();
    // Invalidate previous unused tokens for this user
    for (const t of state.verificationTokens) {
      if (t.user_id === userId && !t.used_at) {
        t.used_at = now.toISOString();
      }
    }
    state.verificationTokens.push({
      id: state.nextTokenId++,
      user_id: userId,
      token_hash: sha256(rawToken),
      created_at: now.toISOString(),
      expires_at: new Date(now.getTime() + VERIFY_TOKEN_TTL_MS).toISOString(),
      used_at: null,
    });
    save();
    return rawToken;
  }

  function createPasswordResetToken(userId) {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const now = new Date();
    for (const t of state.passwordResetTokens) {
      if (t.user_id === userId && !t.used_at) {
        t.used_at = now.toISOString();
      }
    }
    state.passwordResetTokens.push({
      id: state.nextTokenId++,
      user_id: userId,
      token_hash: sha256(rawToken),
      created_at: now.toISOString(),
      expires_at: new Date(now.getTime() + RESET_TOKEN_TTL_MS).toISOString(),
      used_at: null,
    });
    save();
    return rawToken;
  }

  return {
    getDemoConfig() {
      const enabled = isDemoModeEnabled();
      return {
        enabled,
        demo_account_enabled: enabled,
        require_email_verification: isEmailVerificationRequired(),
        accounts: enabled
          ? DEMO_ACCOUNT_SPECS.map((a) => ({
              key: a.key,
              label: a.label,
              email: a.email,
              username: a.username,
              full_name: a.full_name,
              role: a.role,
              role_label: ROLE_LABELS[a.role] || a.role,
              job_title: a.job_title,
              dashboard_path: a.key === 'employee' ? '/workspace' : '/',
            }))
          : [],
      };
    },

    register(payload = {}, { ipAddress = '' } = {}) {
      const fullName = String(payload.full_name || '').trim();
      const email = normalizeEmail(payload.email);
      const username = normalizeUsername(payload.username);
      const password = String(payload.password || '');
      const confirmPassword = String(payload.confirm_password ?? payload.password_confirm ?? '');
      const acceptedTerms = Boolean(payload.accepted_terms);

      const fieldErrors = {};
      if (fullName.length < 2) fieldErrors.full_name = ['Full name must be at least 2 characters.'];
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fieldErrors.email = ['Enter a valid email address.'];
      if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
        fieldErrors.username = ['Username must be 3–32 characters (letters, numbers, dot, underscore, hyphen).'];
      }
      const pwErrors = validatePasswordStrength(password);
      if (pwErrors.length) fieldErrors.password = pwErrors;
      if (password !== confirmPassword) {
        fieldErrors.confirm_password = ['Passwords do not match.'];
      }
      if (!acceptedTerms) {
        fieldErrors.accepted_terms = ['You must accept the Terms and Conditions.'];
      }
      if (Object.keys(fieldErrors).length > 0) {
        throw new ApiError(400, 'Please correct the highlighted registration fields.', fieldErrors);
      }

      if (state.users.some((u) => normalizeEmail(u.email) === email)) {
        throw new ApiError(409, 'An account with this email already exists.', {
          email: ['This email address is already registered.'],
        });
      }
      if (state.users.some((u) => normalizeUsername(u.username) === username)) {
        throw new ApiError(409, 'This username is already taken.', {
          username: ['This username is already taken.'],
        });
      }

      // CRITICAL: Never grant admin privileges on self-registration!
      const primaryOrg = organizationsStore?.listOrganizations?.()?.results?.[0] || null;
      const user = {
        id: state.nextUserId++,
        full_name: fullName,
        email,
        username,
        password_hash: hashPassword(password),
        default_role: 'employee',
        is_super_admin: false,
        is_verified: false,
        is_active: true,
        is_demo: false,
        organization_id: primaryOrg?.id ?? null,
        membership_id: null,
        job_title: 'Team Member',
        department: '',
        failed_login_attempts: 0,
        locked_until: null,
        last_login_at: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      state.users.push(user);
      const rawVerifyToken = createEmailVerificationToken(user.id);
      recordAudit({
        userId: user.id,
        organizationId: user.organization_id,
        action: 'register',
        ipAddress,
        metadata: { email },
      });
      save();

      return {
        user: buildSanitizedUser(user),
        verification_required: isEmailVerificationRequired(),
        message: 'Account created successfully. Please check your email to verify your account.',
        // Only exposed in non-production preview so testers can verify without SMTP
        ...(process.env.NODE_ENV !== 'production' ? { preview_verification_token: rawVerifyToken } : {}),
      };
    },

    login(payload = {}, { userAgent = '', ipAddress = '' } = {}) {
      const identifier = String(payload.identifier || payload.email || payload.username || '').trim().toLowerCase();
      const password = String(payload.password || '');
      const rememberMe = Boolean(payload.remember_me);

      if (!identifier || !password) {
        throw new ApiError(400, 'Email/username and password are required.');
      }

      const user = state.users.find(
        (u) => normalizeEmail(u.email) === identifier || normalizeUsername(u.username) === identifier
      );

      if (!user) {
        recordAudit({ action: 'login_failed', ipAddress, metadata: { identifier_hint: identifier.slice(0, 3) + '***' } });
        save();
        throw new ApiError(401, 'Invalid email/username or password.');
      }

      if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
        recordAudit({ userId: user.id, action: 'login_locked', ipAddress });
        save();
        throw new ApiError(
          429,
          'Too many failed login attempts. Your account is temporarily locked. Please try again later.'
        );
      }

      if (!user.is_active) {
        recordAudit({ userId: user.id, action: 'login_disabled', ipAddress });
        save();
        throw new ApiError(403, 'This account has been deactivated. Contact your workspace administrator.');
      }

      if (user.is_demo) {
        recordAudit({ userId: user.id, action: 'demo_password_login_blocked', ipAddress });
        save();
        throw new ApiError(403, 'Demo accounts must sign in using the Explore Demo button.');
      }

      if (!verifyPassword(password, user.password_hash)) {
        user.failed_login_attempts = (user.failed_login_attempts || 0) + 1;
        if (user.failed_login_attempts >= MAX_FAILED_ATTEMPTS) {
          user.locked_until = new Date(Date.now() + LOCKOUT_DURATION_MS).toISOString();
          recordAudit({ userId: user.id, action: 'login_locked', ipAddress });
        } else {
          recordAudit({ userId: user.id, action: 'login_failed', ipAddress });
        }
        save();
        throw new ApiError(401, 'Invalid email/username or password.');
      }

      if (isEmailVerificationRequired() && !user.is_verified) {
        throw new ApiError(
          403,
          'Please verify your email address before signing in.',
          { code: 'email_not_verified', email: user.email }
        );
      }

      user.failed_login_attempts = 0;
      user.locked_until = null;
      user.last_login_at = new Date().toISOString();

      const issued = issueSessionTokens(user, { rememberMe, userAgent, ipAddress });
      recordAudit({
        userId: user.id,
        organizationId: issued.user.organization_id,
        action: 'login_success',
        ipAddress,
        metadata: { remember_me: rememberMe },
      });
      save();
      return issued;
    },

    demoLogin(demoKey, { userAgent = '', ipAddress = '' } = {}) {
      if (!isDemoModeEnabled()) {
        throw new ApiError(403, 'Demo login is disabled in this environment.');
      }
      ensureDemoUsers();
      const key = String(demoKey || '').trim().toLowerCase();
      const user = state.users.find((u) => u.is_demo && u.demo_key === key);
      if (!user) {
        throw new ApiError(404, 'Requested demo account was not found.');
      }
      if (!user.is_active) {
        throw new ApiError(403, 'This demo account is disabled.');
      }
      user.last_login_at = new Date().toISOString();
      const issued = issueSessionTokens(user, { rememberMe: false, userAgent, ipAddress });
      recordAudit({
        userId: user.id,
        organizationId: issued.user.organization_id,
        action: 'demo_login',
        ipAddress,
        metadata: { demo_key: key, is_demo: true },
      });
      save();
      return issued;
    },

    refreshTokens(rawRefreshToken, { userAgent = '', ipAddress = '' } = {}) {
      const verified = verifyJwt(rawRefreshToken, 'refresh', getSecret());
      if (!verified.valid) {
        throw new ApiError(401, 'Session expired. Please sign in again.');
      }
      const { sub, jti, fam, rm } = verified.payload;
      const userId = Number(sub);
      const tokenHash = sha256(rawRefreshToken);

      const session = state.sessions.find((s) => s.jti === jti && s.user_id === userId);
      if (!session || session.token_hash !== tokenHash) {
        revokeSessionFamily(fam, 'reuse_detected');
        recordAudit({ userId, action: 'token_reuse_detected', ipAddress });
        save();
        throw new ApiError(401, 'Invalid or reused refresh token. All sessions in this chain were revoked.');
      }

      if (session.revoked_at) {
        // Reuse of a rotated/revoked token — revoke the entire token family!
        revokeSessionFamily(session.family_id, 'reuse_detected');
        recordAudit({ userId, action: 'token_reuse_detected', ipAddress });
        save();
        throw new ApiError(401, 'Refresh token reuse detected. Please sign in again.');
      }

      if (new Date(session.expires_at).getTime() <= Date.now()) {
        session.revoked_at = new Date().toISOString();
        save();
        throw new ApiError(401, 'Session expired. Please sign in again.');
      }

      const user = state.users.find((u) => u.id === userId);
      if (!user || !user.is_active) {
        revokeSessionFamily(session.family_id, 'account_inactive');
        save();
        throw new ApiError(403, 'Account is disabled or no longer exists.');
      }

      // Rotate refresh token
      const next = issueSessionTokens(user, {
        rememberMe: Boolean(rm ?? session.remember_me),
        userAgent: userAgent || session.user_agent,
        ipAddress: ipAddress || session.ip_address,
        familyId: session.family_id,
      });
      session.revoked_at = new Date().toISOString();
      session.revoke_reason = 'rotated';
      session.replaced_by_jti = state.sessions[0]?.jti || null;
      recordAudit({ userId, action: 'token_refresh', ipAddress });
      save();
      return next;
    },

    logout(rawRefreshToken, { actorUserId = null, ipAddress = '' } = {}) {
      if (rawRefreshToken) {
        const verified = verifyJwt(rawRefreshToken, 'refresh', getSecret());
        if (verified.valid) {
          revokeSessionFamily(verified.payload.fam, 'logout');
          recordAudit({ userId: Number(verified.payload.sub), action: 'logout', ipAddress });
          save();
          return { message: 'Signed out successfully.' };
        }
      }
      if (actorUserId) {
        recordAudit({ userId: actorUserId, action: 'logout', ipAddress });
        save();
      }
      return { message: 'Signed out successfully.' };
    },

    logoutAll(userId, { ipAddress = '' } = {}) {
      const revokedCount = revokeAllUserSessions(userId);
      recordAudit({ userId, action: 'logout_all', ipAddress, metadata: { revoked_sessions: revokedCount } });
      save();
      return { message: 'Signed out from all devices.', revoked_sessions: revokedCount };
    },

    verifyAccessToken(accessToken) {
      const verified = verifyJwt(accessToken, 'access', getSecret());
      if (!verified.valid) return null;
      const userId = Number(verified.payload.sub);
      const user = state.users.find((u) => u.id === userId);
      if (!user || !user.is_active) return null;
      // Ensure the token's family still has at least one active non-revoked session
      if (verified.payload.fam) {
        const hasActiveSession = state.sessions.some(
          (s) =>
            s.user_id === userId &&
            s.family_id === verified.payload.fam &&
            !s.revoked_at &&
            new Date(s.expires_at).getTime() > Date.now()
        );
        if (!hasActiveSession) return null;
      }
      const membership = findMembershipForUser(user);
      return buildSanitizedUser(user, membership);
    },

    getUserById(userId) {
      const user = state.users.find((u) => u.id === Number(userId));
      if (!user) return null;
      return buildSanitizedUser(user);
    },

    updateProfile(userId, payload = {}) {
      const user = state.users.find((u) => u.id === Number(userId));
      if (!user) throw new ApiError(404, 'User not found.');
      if (payload.full_name !== undefined) {
        const fullName = String(payload.full_name).trim();
        if (fullName.length < 2) throw new ApiError(400, 'Full name must be at least 2 characters.');
        user.full_name = fullName;
      }
      if (payload.job_title !== undefined) {
        user.job_title = String(payload.job_title).trim().slice(0, 120);
      }
      if (payload.department !== undefined) {
        user.department = String(payload.department).trim().slice(0, 100);
      }
      user.updated_at = new Date().toISOString();
      save();
      return buildSanitizedUser(user);
    },

    verifyEmail(rawToken, { ipAddress = '' } = {}) {
      const hash = sha256(String(rawToken || '').trim());
      if (!rawToken) throw new ApiError(400, 'Verification token is required.');
      const entry = state.verificationTokens.find((t) => t.token_hash === hash);
      if (!entry || entry.used_at) {
        throw new ApiError(400, 'Verification link is invalid or has already been used.');
      }
      if (new Date(entry.expires_at).getTime() <= Date.now()) {
        throw new ApiError(400, 'Verification link has expired. Please request a new one.');
      }
      const user = state.users.find((u) => u.id === entry.user_id);
      if (!user) throw new ApiError(404, 'Account not found.');
      entry.used_at = new Date().toISOString();
      user.is_verified = true;
      user.updated_at = new Date().toISOString();
      recordAudit({ userId: user.id, action: 'email_verified', ipAddress });
      save();
      return { message: 'Email verified successfully. You can now access all workspace features.', user: sanitizeUser(user, findMembershipForUser(user)) };
    },

    resendVerification(emailInput, { ipAddress = '' } = {}) {
      const email = normalizeEmail(emailInput);
      const user = state.users.find((u) => normalizeEmail(u.email) === email);
      // Anti-enumeration: always return neutral success response
      if (!user || user.is_verified || !user.is_active) {
        return { message: 'If an unverified account exists for that email, a verification link has been sent.' };
      }
      const token = createEmailVerificationToken(user.id);
      recordAudit({ userId: user.id, action: 'email_verification_resent', ipAddress });
      save();
      return {
        message: 'If an unverified account exists for that email, a verification link has been sent.',
        ...(process.env.NODE_ENV !== 'production' ? { preview_verification_token: token } : {}),
      };
    },

    requestPasswordReset(emailInput, { ipAddress = '' } = {}) {
      const email = normalizeEmail(emailInput);
      const user = state.users.find((u) => normalizeEmail(u.email) === email && u.is_active && !u.is_demo);
      // Anti-enumeration: identical response regardless of whether email exists
      if (!user) {
        return {
          message: 'If an account matches that email address, we have sent password reset instructions.',
        };
      }
      const token = createPasswordResetToken(user.id);
      recordAudit({ userId: user.id, action: 'password_reset_requested', ipAddress });
      save();
      return {
        message: 'If an account matches that email address, we have sent password reset instructions.',
        ...(process.env.NODE_ENV !== 'production' ? { preview_reset_token: token } : {}),
      };
    },

    resetPassword(payload = {}, { ipAddress = '' } = {}) {
      const rawToken = String(payload.token || '').trim();
      const newPassword = String(payload.new_password || payload.password || '');
      const confirmPassword = String(payload.confirm_password ?? '');

      if (!rawToken) throw new ApiError(400, 'Reset token is required.');
      const pwErrors = validatePasswordStrength(newPassword);
      if (pwErrors.length) throw new ApiError(400, pwErrors[0], { new_password: pwErrors });
      if (newPassword !== confirmPassword) {
        throw new ApiError(400, 'Passwords do not match.', { confirm_password: ['Passwords do not match.'] });
      }

      const hash = sha256(rawToken);
      const entry = state.passwordResetTokens.find((t) => t.token_hash === hash);
      if (!entry || entry.used_at) {
        throw new ApiError(400, 'Password reset link is invalid or has already been used.');
      }
      if (new Date(entry.expires_at).getTime() <= Date.now()) {
        throw new ApiError(400, 'Password reset link has expired. Please request a new one.');
      }

      const user = state.users.find((u) => u.id === entry.user_id);
      if (!user) throw new ApiError(404, 'Account not found.');

      entry.used_at = new Date().toISOString();
      user.password_hash = hashPassword(newPassword);
      user.failed_login_attempts = 0;
      user.locked_until = null;
      user.updated_at = new Date().toISOString();

      // CRITICAL: Revoke ALL existing refresh sessions after password reset!
      const revokedSessions = revokeAllUserSessions(user.id);
      recordAudit({
        userId: user.id,
        action: 'password_reset_completed',
        ipAddress,
        metadata: { revoked_sessions: revokedSessions },
      });
      save();
      return {
        message: 'Your password has been reset. All previous sessions have been signed out.',
        revoked_sessions: revokedSessions,
      };
    },

    changePassword(userId, payload = {}, { ipAddress = '' } = {}) {
      const user = state.users.find((u) => u.id === Number(userId));
      if (!user) throw new ApiError(404, 'User not found.');
      if (user.is_demo) {
        throw new ApiError(403, 'Demo account passwords cannot be changed.');
      }
      const currentPassword = String(payload.current_password || '');
      const newPassword = String(payload.new_password || '');
      const confirmPassword = String(payload.confirm_password ?? '');

      if (!verifyPassword(currentPassword, user.password_hash)) {
        throw new ApiError(400, 'Current password is incorrect.', { current_password: ['Incorrect current password.'] });
      }
      const pwErrors = validatePasswordStrength(newPassword);
      if (pwErrors.length) throw new ApiError(400, pwErrors[0], { new_password: pwErrors });
      if (newPassword !== confirmPassword) {
        throw new ApiError(400, 'New passwords do not match.', { confirm_password: ['Passwords do not match.'] });
      }

      user.password_hash = hashPassword(newPassword);
      user.updated_at = new Date().toISOString();
      const revoked = revokeAllUserSessions(user.id);
      recordAudit({ userId: user.id, action: 'password_changed', ipAddress, metadata: { revoked_sessions: revoked } });
      save();
      return { message: 'Password updated successfully. Please sign in again on other devices.', revoked_sessions: revoked };
    },

    listSessions(userId, currentFamilyId = null) {
      const now = Date.now();
      return state.sessions
        .filter(
          (s) =>
            s.user_id === Number(userId) &&
            !s.revoked_at &&
            new Date(s.expires_at).getTime() > now
        )
        .map((s) => ({
          id: s.id,
          user_agent: s.user_agent || 'Unknown device',
          ip_address: s.ip_address || '',
          remember_me: Boolean(s.remember_me),
          created_at: s.created_at,
          last_used_at: s.last_used_at,
          expires_at: s.expires_at,
          is_current: Boolean(currentFamilyId && s.family_id === currentFamilyId),
        }));
    },

    revokeSession(userId, sessionId, { ipAddress = '' } = {}) {
      const target = state.sessions.find((s) => s.id === Number(sessionId) && s.user_id === Number(userId));
      if (!target) throw new ApiError(404, 'Session not found.');
      revokeSessionFamily(target.family_id, 'user_revoked');
      recordAudit({ userId: Number(userId), action: 'session_revoked', ipAddress, metadata: { session_id: target.id } });
      save();
      return { message: 'Session revoked.' };
    },

    listAuditLogs(requester) {
      if (requester.is_demo) {
        const items = state.auditLogs.filter(
          (entry) => entry.user_id === requester.id || entry.metadata?.is_demo === true
        );
        return { count: items.length, results: items.slice(0, 100) };
      }
      const isPrivileged = roleAtLeast(requester.role, 'organization_admin');
      const items = state.auditLogs.filter((entry) => {
        if (requester.is_super_admin) return true;
        if (isPrivileged && requester.organization_id && entry.organization_id === requester.organization_id) {
          return true;
        }
        return entry.user_id === requester.id;
      });
      return { count: items.length, results: items.slice(0, 100) };
    },

    deactivateAccount(userId, { ipAddress = '' } = {}) {
      const user = state.users.find((u) => u.id === Number(userId));
      if (!user) throw new ApiError(404, 'User not found.');
      if (user.is_demo) throw new ApiError(403, 'Demo accounts cannot be deactivated.');
      user.is_active = false;
      user.updated_at = new Date().toISOString();
      revokeAllUserSessions(user.id);
      recordAudit({ userId: user.id, action: 'account_deactivated', ipAddress });
      save();
      return { message: 'Account deactivated and all sessions signed out.' };
    },

    deleteAccount(userId, { password = '', confirmation = '', ipAddress = '' } = {}) {
      const user = state.users.find((u) => u.id === Number(userId));
      if (!user) throw new ApiError(404, 'User not found.');
      if (user.is_demo) throw new ApiError(403, 'Demo accounts cannot be deleted.');
      if (String(confirmation).trim() !== 'DELETE') {
        throw new ApiError(400, 'Please type DELETE to confirm account deletion.');
      }
      if (!verifyPassword(password, user.password_hash)) {
        throw new ApiError(400, 'Password verification failed.');
      }
      revokeAllUserSessions(user.id);
      recordAudit({ userId: user.id, action: 'account_deleted', ipAddress });
      state.users = state.users.filter((u) => u.id !== user.id);
      save();
      return { message: 'Your account has been permanently deleted.' };
    },

    updateMemberRole(actor, orgId, membershipId, nextRole, { ipAddress = '' } = {}) {
      const normalizedRole = String(nextRole || '').trim().toLowerCase();
      if (!VALID_ROLES.has(normalizedRole)) {
        throw new ApiError(400, 'Invalid role specified.');
      }
      if (!roleAtLeast(actor.role, 'organization_admin')) {
        throw new ApiError(403, 'Only organization admins or owners can modify member roles.');
      }
      if (!actor.is_super_admin && actor.organization_id !== Number(orgId)) {
        throw new ApiError(403, 'You cannot manage roles outside your organization.');
      }
      // Prevent privilege escalation: cannot assign a role strictly higher than actor's own rank
      if (!actor.is_super_admin && (ROLE_RANK[normalizedRole] || 0) > (ROLE_RANK[actor.role] || 0)) {
        throw new ApiError(403, 'You cannot assign a role higher than your own.');
      }
      if (actor.is_demo) {
        const members = organizationsStore.getRawMembersByOrganization(orgId) || [];
        const targetMember = members.find((m) => Number(m.id) === Number(membershipId));
        if (targetMember) {
          const isTargetDemo = DEMO_ACCOUNT_SPECS.some(
            (spec) => normalizeEmail(spec.email) === normalizeEmail(targetMember.email)
          );
          if (!isTargetDemo) {
            throw new ApiError(403, 'Demo accounts cannot modify roles for non-demo users.');
          }
        }
      }
      const mappedOrgRole =
        normalizedRole === 'manager'
          ? 'project_manager'
          : normalizedRole === 'organization_owner' || normalizedRole === 'super_admin'
            ? 'organization_admin'
            : normalizedRole === 'guest'
              ? 'employee'
              : normalizedRole;

      const updated = organizationsStore.updateEmployee(orgId, membershipId, { role: mappedOrgRole }, actor.full_name);
      recordAudit({
        userId: updated.id,
        actorId: actor.id,
        organizationId: Number(orgId),
        action: 'role_updated',
        ipAddress,
        metadata: { membership_id: Number(membershipId), new_role: normalizedRole },
      });
      save();
      return updated;
    },
  };
}
