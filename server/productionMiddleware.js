import crypto from 'node:crypto';

const SENSITIVE_KEY_RE =
  /(authorization|bearer|password|secret|api[_-]?key|access[_-]?token|refresh[_-]?token|cookie|set-cookie|code|state)/i;

export function redactLogString(input) {
  if (input === null || input === undefined) return '';
  return String(input).replace(
    /((?:authorization|bearer|password|secret|api[_-]?key|access[_-]?token|refresh[_-]?token|cookie|code|state)=)([^&\s"']+)/gi,
    '$1[REDACTED]'
  );
}

export function sanitizeLogMeta(obj = {}) {
  const clean = {};
  for (const [key, value] of Object.entries(obj)) {
    if (SENSITIVE_KEY_RE.test(key)) {
      clean[key] = '[REDACTED]';
    } else if (typeof value === 'string') {
      clean[key] = redactLogString(value);
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

export function logJson(level, message, meta = {}) {
  const record = {
    timestamp: new Date().toISOString(),
    level,
    message: redactLogString(message),
    ...sanitizeLogMeta(meta),
  };
  const line = JSON.stringify(record);
  if (level === 'error' || level === 'warn') {
    console.error(line);
  } else {
    console.log(line);
  }
  return record;
}

function getFullPath(req) {
  const raw = req.originalUrl ? req.originalUrl.split('?')[0] : `${req.baseUrl || ''}${req.path || ''}`;
  return String(raw || '/');
}

function isHealthCheckPath(pathname) {
  return (
    pathname === '/api/health' ||
    pathname === '/api/health/' ||
    pathname.startsWith('/api/health/') ||
    pathname === '/health' ||
    pathname === '/health/' ||
    pathname.startsWith('/health/')
  );
}

/**
 * Adds security response headers without breaking AI Studio iframe embedding in dev/preview.
 * Uses COOP same-origin-allow-popups so OAuth popup callbacks continue to work.
 */
export function createSecurityHeadersMiddleware({ isProduction = false } = {}) {
  return (req, res, next) => {
    const requestId = req.headers['x-request-id'] || crypto.randomUUID();
    req.requestId = String(requestId).slice(0, 64);
    res.setHeader('X-Request-Id', req.requestId);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');

    if (isProduction) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    if (getFullPath(req).startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store');
    }
    next();
  };
}

/**
 * Lightweight structured request logger emitting JSON in production.
 * Skips verbose health check polling noise.
 */
export function createRequestLoggerMiddleware({ isProduction = false } = {}) {
  return (req, res, next) => {
    const started = Date.now();
    res.on('finish', () => {
      const fullPath = getFullPath(req);
      if (!isProduction && !fullPath.startsWith('/api/')) return;
      if (isHealthCheckPath(fullPath) && !fullPath.startsWith('/api/health/ready')) {
        return;
      }
      const durationMs = Date.now() - started;
      const safePath = redactLogString(fullPath);
      if (isProduction || res.statusCode >= 400) {
        logJson(res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info', 'http_request', {
          request_id: req.requestId,
          method: req.method,
          path: safePath,
          status_code: res.statusCode,
          duration_ms: durationMs,
        });
      }
    });
    next();
  };
}

/**
 * Sliding-window in-memory rate limiter for Express API routes.
 * Note: For horizontally scaled multi-instance deployments, enforce Redis-backed throttling at Django/proxy layer.
 */
export function createRateLimiter({
  windowMs = 60 * 1000,
  maxRequests = Number(process.env.API_RATE_LIMIT_MAX || 300),
  aiMaxRequests = Number(process.env.API_RATE_LIMIT_AI_MAX || 45),
  maxBuckets = 10000,
} = {}) {
  const buckets = new Map();

  function prune(now) {
    if (buckets.size < maxBuckets) return;
    for (const [key, entry] of buckets.entries()) {
      if (now - entry.windowStart >= windowMs) {
        buckets.delete(key);
      }
    }
    if (buckets.size >= maxBuckets) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey !== undefined) buckets.delete(oldestKey);
    }
  }

  return (req, res, next) => {
    const fullPath = getFullPath(req);
    if (isHealthCheckPath(fullPath)) {
      return next();
    }

    const now = Date.now();
    prune(now);

    const ip = String(req.ip || req.socket?.remoteAddress || 'unknown').slice(0, 64);
    const isAiRoute = fullPath.startsWith('/api/ai/');
    const limit = isAiRoute ? aiMaxRequests : maxRequests;
    const key = `${ip}:${isAiRoute ? 'ai' : 'api'}`;

    let entry = buckets.get(key);
    if (!entry || now - entry.windowStart >= windowMs) {
      entry = { windowStart: now, count: 0 };
      buckets.set(key, entry);
    }

    entry.count += 1;
    const remaining = Math.max(0, limit - entry.count);
    const resetSeconds = Math.ceil((entry.windowStart + windowMs - now) / 1000);

    res.setHeader('RateLimit-Limit', String(limit));
    res.setHeader('RateLimit-Remaining', String(remaining));
    res.setHeader('RateLimit-Reset', String(Math.max(1, resetSeconds)));

    if (entry.count > limit) {
      res.setHeader('Retry-After', String(Math.max(1, resetSeconds)));
      return res.status(429).json({
        status: 'error',
        message: 'Too many requests. Please slow down and try again shortly.',
      });
    }
    return next();
  };
}

/**
 * Global safe Express error handler — handles malformed JSON, oversized payloads,
 * and masks stack traces in production.
 */
export function createSafeErrorHandler({ isProduction = false } = {}) {
  return (err, req, res, _next) => {
    if (res.headersSent) return;

    if (err?.type === 'entity.too.large' || err?.status === 413) {
      return res.status(413).json({
        status: 'error',
        message: 'Request payload is too large.',
      });
    }
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid JSON request body.',
      });
    }

    const statusCode = Number(err?.statusCode || err?.status || 500);
    if (statusCode >= 500) {
      logJson('error', 'unhandled_server_error', {
        request_id: req.requestId,
        method: req.method,
        path: redactLogString(req.originalUrl?.split('?')[0] || req.path),
        error_name: err?.name || 'Error',
        error_message: isProduction ? 'masked_in_production' : String(err?.message || ''),
      });
    }

    const message =
      statusCode >= 500 && isProduction
        ? 'An unexpected internal error occurred. Please try again later.'
        : String(err?.message || 'Request failed.');

    const fieldErrors =
      statusCode >= 400 && statusCode < 500 ? err?.fields || err?.errors || undefined : undefined;
    return res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 500).json({
      status: 'error',
      message,
      ...(fieldErrors ? { errors: fieldErrors } : {}),
      request_id: req.requestId,
    });
  };
}

export function buildAllowedOrigins() {
  const configured = String(process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s && s !== '*');

  const appUrl = String(process.env.APP_URL || '').trim();
  const base = [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    ...configured,
  ];
  if (appUrl && appUrl !== '*') base.push(appUrl);
  return new Set(base);
}

export function buildReadinessPayload({ storesReady = true, isProduction = false } = {}) {
  return {
    status: storesReady ? 'ready' : 'degraded',
    runtime: 'express-preview-mirror',
    uptime_seconds: Math.floor(process.uptime()),
    environment: isProduction ? 'production' : process.env.NODE_ENV || 'development',
    checks: {
      stores: { status: storesReady ? 'ok' : 'error' },
      encryption_key_configured: {
        status: Boolean(String(process.env.INTEGRATION_ENCRYPTION_KEY || '').trim())
          ? 'configured'
          : 'ephemeral_dev_fallback',
      },
      gemini_configured: {
        status: Boolean(String(process.env.GEMINI_API_KEY || '').trim())
          ? 'configured'
          : 'not_configured',
      },
    },
    notes: {
      authentication_status: 'reserved_for_phase_20',
    },
  };
}
