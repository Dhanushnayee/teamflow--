import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import {
  buildAllowedOrigins,
  buildReadinessPayload,
  createRateLimiter,
  createSafeErrorHandler,
  createSecurityHeadersMiddleware,
  redactLogString,
  sanitizeLogMeta,
} from './productionMiddleware.js';

function startTestServer(app) {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((r) => server.close(r)),
      });
    });
  });
}

test('redactLogString and sanitizeLogMeta scrub secrets and tokens', () => {
  const raw = 'GET /auth/callback?code=abc123&state=xyz789&access_token=tok_secret';
  const clean = redactLogString(raw);
  assert.ok(!clean.includes('abc123'));
  assert.ok(!clean.includes('xyz789'));
  assert.ok(!clean.includes('tok_secret'));

  const meta = sanitizeLogMeta({
    method: 'GET',
    authorization: 'Bearer secret-token',
    cookie: 'session=123',
    password: 'hidden',
  });
  assert.equal(meta.method, 'GET');
  assert.equal(meta.authorization, '[REDACTED]');
  assert.equal(meta.cookie, '[REDACTED]');
  assert.equal(meta.password, '[REDACTED]');
});

test('buildAllowedOrigins rejects wildcard origins', () => {
  const prev = process.env.CORS_ALLOWED_ORIGINS;
  process.env.CORS_ALLOWED_ORIGINS = '*,https://app.teamflow.example';
  const origins = buildAllowedOrigins();
  assert.equal(origins.has('*'), false);
  assert.equal(origins.has('https://app.teamflow.example'), true);
  if (prev === undefined) delete process.env.CORS_ALLOWED_ORIGINS;
  else process.env.CORS_ALLOWED_ORIGINS = prev;
});

test('security headers, rate limiter, readiness probe, and error masking work end-to-end', async (t) => {
  const app = express();
  app.use(createSecurityHeadersMiddleware({ isProduction: true }));
  app.use('/api', createRateLimiter({ maxRequests: 2, aiMaxRequests: 1, windowMs: 10000 }));
  app.use(express.json({ limit: '1kb' }));

  app.get('/api/health/ready/', (_req, res) => {
    res.json(buildReadinessPayload({ storesReady: true, isProduction: true }));
  });
  app.get('/api/data', (_req, res) => res.json({ ok: true }));
  app.post('/api/data', (req, res) => res.json({ received: Boolean(req.body) }));
  app.get('/api/boom', () => {
    throw new Error('secret internal stack detail');
  });
  app.use(createSafeErrorHandler({ isProduction: true }));

  const srv = await startTestServer(app);
  t.after(() => srv.close());

  // Readiness probe bypasses rate limiter and sets security headers
  const readyRes = await fetch(`${srv.baseUrl}/api/health/ready/`);
  assert.equal(readyRes.status, 200);
  assert.equal(readyRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(readyRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.equal(readyRes.headers.get('cache-control'), 'no-store');
  assert.ok(readyRes.headers.get('strict-transport-security')?.includes('max-age='));
  assert.equal(readyRes.headers.get('cross-origin-opener-policy'), 'same-origin-allow-popups');
  const readyJson = await readyRes.json();
  assert.equal(readyJson.status, 'ready');
  assert.equal(readyJson.notes.authentication_status, 'reserved_for_phase_20');

  // First 2 requests pass, 3rd is rate-limited with 429
  assert.equal((await fetch(`${srv.baseUrl}/api/data`)).status, 200);
  assert.equal((await fetch(`${srv.baseUrl}/api/boom`)).status, 500);
  const limitedRes = await fetch(`${srv.baseUrl}/api/data`);
  assert.equal(limitedRes.status, 429);
  assert.ok(limitedRes.headers.get('retry-after'));
});

test('safe error handler masks production 500 messages and rejects malformed JSON cleanly', async (t) => {
  const app = express();
  app.use(express.json({ limit: '1kb' }));
  app.post('/api/echo', (req, res) => res.json(req.body));
  app.get('/api/fail', () => {
    throw new Error('DB_PASSWORD=supersecret');
  });
  app.use(createSafeErrorHandler({ isProduction: true }));

  const srv = await startTestServer(app);
  t.after(() => srv.close());

  const badJsonRes = await fetch(`${srv.baseUrl}/api/echo`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{bad json',
  });
  assert.equal(badJsonRes.status, 400);

  const failRes = await fetch(`${srv.baseUrl}/api/fail`);
  assert.equal(failRes.status, 500);
  const failBody = await failRes.json();
  assert.ok(!JSON.stringify(failBody).includes('supersecret'));
});

test('safe error handler preserves 4xx field errors and never leaks 5xx fields', async (t) => {
  const app = express();
  app.get('/api/val-err', () => {
    const err = new Error('Please correct the highlighted fields.');
    err.status = 400;
    err.fields = { full_name: ['Full name is required.'] };
    throw err;
  });
  app.get('/api/server-err', () => {
    const err = new Error('internal boom');
    err.status = 500;
    err.fields = { secret: 'should_not_leak' };
    throw err;
  });
  app.use(createSafeErrorHandler({ isProduction: true }));
  const srv = await startTestServer(app);
  t.after(() => srv.close());

  const valRes = await fetch(`${srv.baseUrl}/api/val-err`);
  assert.equal(valRes.status, 400);
  const valBody = await valRes.json();
  assert.deepEqual(valBody.errors, { full_name: ['Full name is required.'] });

  const srvRes = await fetch(`${srv.baseUrl}/api/server-err`);
  assert.equal(srvRes.status, 500);
  const srvBody = await srvRes.json();
  assert.equal(srvBody.errors, undefined);
});
