import express from 'express';
import {
  REFRESH_COOKIE_NAME,
  isDemoModeEnabled,
  roleAtLeast,
} from './authStore.js';
import { createRateLimiter } from './productionMiddleware.js';
import { createOtpService, isUnlimitedOtpResendAllowed } from './otpService.js';

function parseCookies(headerValue) {
  const out = {};
  if (!headerValue || typeof headerValue !== 'string') return out;
  for (const part of headerValue.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function getClientIp(req) {
  return String(req.ip || req.socket?.remoteAddress || '').slice(0, 64);
}

function getRefreshCookieOptions(req, maxAgeSec) {
  const isHttps =
    req.secure ||
    String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https' ||
    process.env.NODE_ENV === 'production';

  return {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    partitioned: isHttps,
    path: '/api/auth',
    maxAge: maxAgeSec * 1000,
  };
}

function setRefreshCookie(req, res, token, ttlSec) {
  const opts = getRefreshCookieOptions(req, ttlSec);
  const parts = [
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    `Path=${opts.path}`,
    `Max-Age=${Math.floor(ttlSec)}`,
    `SameSite=${opts.sameSite === 'none' ? 'None' : 'Lax'}`,
  ];
  if (opts.secure) parts.push('Secure');
  if (opts.partitioned) parts.push('Partitioned');
  res.append('Set-Cookie', parts.join('; '));
}

function clearRefreshCookie(req, res) {
  const opts = getRefreshCookieOptions(req, 0);
  const parts = [
    `${REFRESH_COOKIE_NAME}=`,
    'HttpOnly',
    `Path=${opts.path}`,
    'Max-Age=0',
    `SameSite=${opts.sameSite === 'none' ? 'None' : 'Lax'}`,
  ];
  if (opts.secure) parts.push('Secure');
  if (opts.partitioned) parts.push('Partitioned');
  res.append('Set-Cookie', parts.join('; '));
}

function verifyCsrfForCookieMutation(req, allowedOrigins) {
  const xrw = String(req.headers['x-requested-with'] || '').trim();
  if (xrw === 'TeamFlow-App' || xrw === 'XMLHttpRequest') return true;
  const origin = String(req.headers.origin || '').trim();
  if (origin && allowedOrigins?.has(origin)) return true;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (origin && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  // Allow same-origin non-browser clients (no Origin header) in tests/dev
  return !origin;
}

function extractBearerToken(req) {
  const header = String(req.headers.authorization || '').trim();
  if (!header.toLowerCase().startsWith('bearer ')) return null;
  return header.slice(7).trim() || null;
}

export function createAuthMiddleware(authStore) {
  return (req, _res, next) => {
    const token = extractBearerToken(req);
    if (token) {
      const user = authStore.verifyAccessToken(token);
      if (user) {
        req.user = user;
        req.authToken = token;
        // Overwrite or clear any spoofed headers with verified JWT claims
        if (user.membership_id != null) {
          req.headers['x-teamflow-actor-id'] = String(user.membership_id);
        } else {
          delete req.headers['x-teamflow-actor-id'];
        }
        req.headers['x-teamflow-role'] = user.role;
      }
    }
    next();
  };
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      status: 'error',
      message: 'Authentication required. Please sign in to continue.',
    });
  }
  return next();
}

export function requireMinRole(minRole) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ status: 'error', message: 'Authentication required.' });
    }
    if (!roleAtLeast(req.user.role, minRole)) {
      return res.status(403).json({
        status: 'error',
        message: 'You do not have permission to perform this action.',
      });
    }
    return next();
  };
}

export function mountAuthRoutes(app, authStore, { allowedOrigins = new Set() } = {}) {
  const router = express.Router();
  const authRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: Number(process.env.AUTH_RATE_LIMIT_MAX || 30),
    aiMaxRequests: 20,
  });

  router.get('/demo-config', (_req, res) => {
    return res.status(200).json(authStore.getDemoConfig());
  });

  router.post('/register', authRateLimiter, (req, res, next) => {
    try {
      const result = authStore.register(req.body, { ipAddress: getClientIp(req) });
      return res.status(201).json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/login', authRateLimiter, (req, res, next) => {
    try {
      const issued = authStore.login(req.body, {
        userAgent: req.headers['user-agent'],
        ipAddress: getClientIp(req),
      });
      setRefreshCookie(req, res, issued.refreshToken, issued.refreshTtlSec);
      return res.status(200).json({
        access_token: issued.accessToken,
        token_type: 'Bearer',
        expires_in: issued.expiresIn,
        user: issued.user,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/demo-login', authRateLimiter, (req, res, next) => {
    try {
      if (!isDemoModeEnabled()) {
        return res.status(403).json({ status: 'error', message: 'Demo login is disabled.' });
      }
      const issued = authStore.demoLogin(req.body?.role || req.body?.key, {
        userAgent: req.headers['user-agent'],
        ipAddress: getClientIp(req),
      });
      setRefreshCookie(req, res, issued.refreshToken, issued.refreshTtlSec);
      return res.status(200).json({
        access_token: issued.accessToken,
        token_type: 'Bearer',
        expires_in: issued.expiresIn,
        user: issued.user,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/refresh', (req, res, next) => {
    try {
      if (!verifyCsrfForCookieMutation(req, allowedOrigins)) {
        return res.status(403).json({ status: 'error', message: 'Cross-site refresh request rejected.' });
      }
      const cookies = parseCookies(req.headers.cookie);
      const rawRefresh = cookies[REFRESH_COOKIE_NAME];
      if (!rawRefresh) {
        return res.status(401).json({ status: 'error', message: 'No active session found.' });
      }
      const nextTokens = authStore.refreshTokens(rawRefresh, {
        userAgent: req.headers['user-agent'],
        ipAddress: getClientIp(req),
      });
      setRefreshCookie(req, res, nextTokens.refreshToken, nextTokens.refreshTtlSec);
      return res.status(200).json({
        access_token: nextTokens.accessToken,
        token_type: 'Bearer',
        expires_in: nextTokens.expiresIn,
        user: nextTokens.user,
      });
    } catch (err) {
      clearRefreshCookie(req, res);
      return next(err);
    }
  });

  router.post('/logout', (req, res) => {
    if (!verifyCsrfForCookieMutation(req, allowedOrigins)) {
      return res.status(403).json({ status: 'error', message: 'Cross-site logout request rejected.' });
    }
    const cookies = parseCookies(req.headers.cookie);
    const result = authStore.logout(cookies[REFRESH_COOKIE_NAME], {
      actorUserId: req.user?.id || null,
      ipAddress: getClientIp(req),
    });
    clearRefreshCookie(req, res);
    return res.status(200).json(result);
  });

  router.post('/logout-all', requireAuth, (req, res) => {
    const result = authStore.logoutAll(req.user.id, { ipAddress: getClientIp(req) });
    clearRefreshCookie(req, res);
    return res.status(200).json(result);
  });

  router.get('/me', requireAuth, (req, res) => {
    return res.status(200).json({ user: req.user });
  });

  router.patch('/me', requireAuth, (req, res, next) => {
    try {
      const updated = authStore.updateProfile(req.user.id, req.body);
      return res.status(200).json({ user: updated });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/verify-email', authRateLimiter, (req, res, next) => {
    try {
      const result = authStore.verifyEmail(req.body?.token, { ipAddress: getClientIp(req) });
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/resend-verification', authRateLimiter, (req, res, next) => {
    try {
      const result = authStore.resendVerification(req.body?.email || req.user?.email, {
        ipAddress: getClientIp(req),
      });
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  });

  const otpService = createOtpService();
  const conditionalOtpRateLimiter = (req, res, next) => {
    if (isUnlimitedOtpResendAllowed(req.body?.email)) {
      return next();
    }
    return authRateLimiter(req, res, next);
  };

  async function handleOtpIssue(req, res, next) {
    try {
      const result = await otpService.issue({
        email: req.body?.email || req.user?.email,
        purpose: req.body?.purpose || 'email_verification',
        ipAddress: getClientIp(req),
      });
      return res.status(result.http_status).json(result.body);
    } catch (err) {
      return next(err);
    }
  }

  router.post('/otp/request', conditionalOtpRateLimiter, handleOtpIssue);
  router.post('/otp/resend', conditionalOtpRateLimiter, handleOtpIssue);
  router.post('/otp/verify', authRateLimiter, (req, res, next) => {
    try {
      const result = otpService.verify({
        email: req.body?.email || req.user?.email,
        code: req.body?.otp || req.body?.code,
        purpose: req.body?.purpose || 'email_verification',
      });
      return res.status(result.http_status).json(result.body);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/forgot-password', authRateLimiter, (req, res, next) => {
    try {
      const result = authStore.requestPasswordReset(req.body?.email, { ipAddress: getClientIp(req) });
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/reset-password', authRateLimiter, (req, res, next) => {
    try {
      const result = authStore.resetPassword(req.body, { ipAddress: getClientIp(req) });
      clearRefreshCookie(req, res);
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/change-password', requireAuth, (req, res, next) => {
    try {
      const result = authStore.changePassword(req.user.id, req.body, { ipAddress: getClientIp(req) });
      clearRefreshCookie(req, res);
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/sessions', requireAuth, (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const rawRefresh = cookies[REFRESH_COOKIE_NAME];
    let currentFamily = null;
    if (rawRefresh) {
      try {
        const parts = rawRefresh.split('.');
        if (parts.length === 3) {
          currentFamily = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'))?.fam || null;
        }
      } catch {
        currentFamily = null;
      }
    }
    return res.status(200).json({ results: authStore.listSessions(req.user.id, currentFamily) });
  });

  router.delete('/sessions/:sessionId', requireAuth, (req, res, next) => {
    try {
      const result = authStore.revokeSession(req.user.id, req.params.sessionId, {
        ipAddress: getClientIp(req),
      });
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/audit-logs', requireAuth, (req, res) => {
    return res.status(200).json(authStore.listAuditLogs(req.user));
  });

  router.post('/deactivate', requireAuth, (req, res, next) => {
    try {
      const result = authStore.deactivateAccount(req.user.id, { ipAddress: getClientIp(req) });
      clearRefreshCookie(req, res);
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/delete-account', requireAuth, (req, res, next) => {
    try {
      const result = authStore.deleteAccount(req.user.id, {
        password: req.body?.password,
        confirmation: req.body?.confirmation,
        ipAddress: getClientIp(req),
      });
      clearRefreshCookie(req, res);
      return res.status(200).json(result);
    } catch (err) {
      return next(err);
    }
  });

  router.patch(
    '/organizations/:orgId/members/:membershipId/role',
    requireMinRole('organization_admin'),
    (req, res, next) => {
      try {
        const updated = authStore.updateMemberRole(
          req.user,
          req.params.orgId,
          req.params.membershipId,
          req.body?.role,
          { ipAddress: getClientIp(req) }
        );
        return res.status(200).json(updated);
      } catch (err) {
        return next(err);
      }
    }
  );

  app.use('/api/auth', router);
}
