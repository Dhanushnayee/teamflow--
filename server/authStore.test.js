import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import { createOrganizationsStore } from './organizationsStore.js';
import {
  MAX_FAILED_ATTEMPTS,
  REFRESH_COOKIE_NAME,
  createAuthStore,
  signJwt,
  verifyJwt,
} from './authStore.js';
import { createAuthMiddleware, mountAuthRoutes } from './authRouter.js';
import { createSafeErrorHandler } from './productionMiddleware.js';

function makeAuthEnv({ jwtSecret = 'test-secret-key-for-unit-tests-only-1234567890' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-auth-test-'));
  const orgsStore = createOrganizationsStore(path.join(dir, 'orgs.json'), { persist: false });
  const authStore = createAuthStore(orgsStore, {
    filePath: path.join(dir, 'auth.json'),
    persist: false,
    jwtSecret,
  });
  return { dir, orgsStore, authStore, jwtSecret };
}

test('registration assigns non-admin employee role and blocks duplicates', () => {
  const { authStore } = makeAuthEnv();
  const res = authStore.register({
    full_name: 'Maya Lin',
    email: 'maya.lin@example.com',
    username: 'maya.lin',
    password: 'StrongPassword!1',
    confirm_password: 'StrongPassword!1',
    accepted_terms: true,
    role: 'super_admin', // Attempted privilege escalation must be ignored
    is_super_admin: true,
  });

  assert.equal(res.user.role, 'employee');
  assert.equal(res.user.is_super_admin, false);
  assert.equal(res.user.is_verified, false);
  assert.ok(res.preview_verification_token);

  assert.throws(
    () =>
      authStore.register({
        full_name: 'Maya Clone',
        email: 'maya.lin@example.com',
        username: 'maya.other',
        password: 'StrongPassword!1',
        confirm_password: 'StrongPassword!1',
        accepted_terms: true,
      }),
    (err) => err.status === 409
  );

  assert.throws(
    () =>
      authStore.register({
        full_name: 'Maya Clone 2',
        email: 'maya2@example.com',
        username: 'maya.lin',
        password: 'StrongPassword!1',
        confirm_password: 'StrongPassword!1',
        accepted_terms: true,
      }),
    (err) => err.status === 409
  );
});

test('email verification is single-use and respects AUTH_REQUIRE_EMAIL_VERIFICATION', () => {
  const prev = process.env.AUTH_REQUIRE_EMAIL_VERIFICATION;
  process.env.AUTH_REQUIRE_EMAIL_VERIFICATION = 'true';
  try {
    const { authStore } = makeAuthEnv();
    const reg = authStore.register({
      full_name: 'Samira Rao',
      email: 'samira@example.com',
      username: 'samira.rao',
      password: 'StrongPassword!2',
      confirm_password: 'StrongPassword!2',
      accepted_terms: true,
    });

    assert.throws(
      () => authStore.login({ identifier: 'samira@example.com', password: 'StrongPassword!2' }),
      (err) => err.status === 403
    );

    const verified = authStore.verifyEmail(reg.preview_verification_token);
    assert.equal(verified.user.is_verified, true);

    // Reusing the same verification token must fail
    assert.throws(
      () => authStore.verifyEmail(reg.preview_verification_token),
      (err) => err.status === 400
    );

    const issued = authStore.login({ identifier: 'samira.rao', password: 'StrongPassword!2' });
    assert.ok(issued.accessToken);
    assert.ok(issued.refreshToken);
  } finally {
    if (prev === undefined) delete process.env.AUTH_REQUIRE_EMAIL_VERIFICATION;
    else process.env.AUTH_REQUIRE_EMAIL_VERIFICATION = prev;
  }
});

test('progressive login lockout triggers after MAX_FAILED_ATTEMPTS and blocks deactivated accounts', () => {
  const { authStore } = makeAuthEnv();
  authStore.register({
    full_name: 'Noah Grant',
    email: 'noah@example.com',
    username: 'noah.grant',
    password: 'StrongPassword!3',
    confirm_password: 'StrongPassword!3',
    accepted_terms: true,
  });

  for (let i = 0; i < MAX_FAILED_ATTEMPTS; i += 1) {
    assert.throws(
      () => authStore.login({ identifier: 'noah@example.com', password: 'WrongPassword!9' }),
      (err) => err.status === 401
    );
  }

  // Next attempt is locked even with correct password
  assert.throws(
    () => authStore.login({ identifier: 'noah@example.com', password: 'StrongPassword!3' }),
    (err) => err.status === 429
  );

  // Deactivated account is rejected
  const reg2 = authStore.register({
    full_name: 'Lena Park',
    email: 'lena@example.com',
    username: 'lena.park',
    password: 'StrongPassword!4',
    confirm_password: 'StrongPassword!4',
    accepted_terms: true,
  });
  authStore.deactivateAccount(reg2.user.id);
  assert.throws(
    () => authStore.login({ identifier: 'lena@example.com', password: 'StrongPassword!4' }),
    (err) => err.status === 403
  );
});

test('HS256 JWT verification rejects tampered and expired tokens', () => {
  const secret = 'jwt-unit-test-secret-abcdef1234567890';
  const valid = signJwt({ type: 'access', sub: '42' }, 60, secret);
  assert.equal(verifyJwt(valid, 'access', secret).valid, true);
  assert.equal(verifyJwt(valid, 'refresh', secret).valid, false);

  const parts = valid.split('.');
  const tampered = `${parts[0]}.${parts[1]}.tamperedsig`;
  assert.equal(verifyJwt(tampered, 'access', secret).valid, false);

  const expired = signJwt({ type: 'access', sub: '42' }, -10, secret);
  assert.equal(verifyJwt(expired, 'access', secret).valid, false);
});

test('refresh rotation revokes old token and reuse detection invalidates entire session family', () => {
  const { authStore } = makeAuthEnv();
  authStore.register({
    full_name: 'Priya Sen',
    email: 'priya@example.com',
    username: 'priya.sen',
    password: 'StrongPassword!5',
    confirm_password: 'StrongPassword!5',
    accepted_terms: true,
  });

  const initial = authStore.login({ identifier: 'priya@example.com', password: 'StrongPassword!5' });
  const rotated = authStore.refreshTokens(initial.refreshToken);
  assert.notEqual(rotated.refreshToken, initial.refreshToken);
  assert.ok(authStore.verifyAccessToken(rotated.accessToken));

  // Attempting to reuse the rotated old refresh token triggers reuse detection
  assert.throws(
    () => authStore.refreshTokens(initial.refreshToken),
    (err) => err.status === 401
  );

  // Even the newer token in the same family must now be revoked
  assert.throws(
    () => authStore.refreshTokens(rotated.refreshToken),
    (err) => err.status === 401
  );
  assert.equal(authStore.verifyAccessToken(rotated.accessToken), null);
});

test('forgot-password uses neutral anti-enumeration response and reset-password revokes all sessions', () => {
  const { authStore } = makeAuthEnv();
  authStore.register({
    full_name: 'Omar Ali',
    email: 'omar@example.com',
    username: 'omar.ali',
    password: 'StrongPassword!6',
    confirm_password: 'StrongPassword!6',
    accepted_terms: true,
  });

  const s1 = authStore.login({ identifier: 'omar@example.com', password: 'StrongPassword!6' });
  const s2 = authStore.login({ identifier: 'omar@example.com', password: 'StrongPassword!6' });

  const unknownReset = authStore.requestPasswordReset('nobody@example.com');
  const realReset = authStore.requestPasswordReset('omar@example.com');
  assert.equal(unknownReset.message, realReset.message);
  assert.equal(unknownReset.preview_reset_token, undefined);
  assert.ok(realReset.preview_reset_token);

  const completed = authStore.resetPassword({
    token: realReset.preview_reset_token,
    new_password: 'NewStrongPassword!7',
    confirm_password: 'NewStrongPassword!7',
  });
  assert.equal(completed.revoked_sessions, 2);

  assert.equal(authStore.verifyAccessToken(s1.accessToken), null);
  assert.equal(authStore.verifyAccessToken(s2.accessToken), null);
  assert.throws(
    () => authStore.login({ identifier: 'omar@example.com', password: 'StrongPassword!6' }),
    (err) => err.status === 401
  );
  assert.ok(authStore.login({ identifier: 'omar@example.com', password: 'NewStrongPassword!7' }).accessToken);
});

test('change-password and logout-all revoke active sessions', () => {
  const { authStore } = makeAuthEnv();
  authStore.register({
    full_name: 'Tara Cole',
    email: 'tara@example.com',
    username: 'tara.cole',
    password: 'StrongPassword!8',
    confirm_password: 'StrongPassword!8',
    accepted_terms: true,
  });

  const s1 = authStore.login({ identifier: 'tara@example.com', password: 'StrongPassword!8' });
  const s2 = authStore.login({ identifier: 'tara@example.com', password: 'StrongPassword!8' });
  assert.equal(authStore.listSessions(s1.user.id).length, 2);

  authStore.logoutAll(s1.user.id);
  assert.equal(authStore.listSessions(s1.user.id).length, 0);
  assert.equal(authStore.verifyAccessToken(s2.accessToken), null);

  const s3 = authStore.login({ identifier: 'tara@example.com', password: 'StrongPassword!8' });
  authStore.changePassword(s3.user.id, {
    current_password: 'StrongPassword!8',
    new_password: 'EvenStrongerPassword!9',
    confirm_password: 'EvenStrongerPassword!9',
  });
  assert.equal(authStore.verifyAccessToken(s3.accessToken), null);
});

test('RBAC prevents privilege escalation and keeps demo accounts enabled by default with explicit opt-out', () => {
  const { authStore } = makeAuthEnv();
  const prevEnv = process.env.NODE_ENV;
  const prevDemo = process.env.DEMO_MODE;
  const prevDemoEnabled = process.env.DEMO_ACCOUNT_ENABLED;

  try {
    process.env.NODE_ENV = 'development';
    delete process.env.DEMO_ACCOUNT_ENABLED;
    delete process.env.DEMO_MODE;
    const admin = authStore.demoLogin('admin');
    const employee = authStore.demoLogin('employee');
    assert.equal(admin.user.is_demo, true);
    assert.equal(employee.user.is_demo, true);

    // Demo accounts cannot sign in with passwords
    assert.throws(
      () => authStore.login({ identifier: admin.user.email, password: 'any-password' }),
      (err) => err.status === 403
    );

    // Employee cannot change roles
    assert.throws(
      () => authStore.updateMemberRole(employee.user, 1, 5, 'organization_admin'),
      (err) => err.status === 403
    );

    // Organization admin cannot promote someone strictly above their own rank
    assert.throws(
      () => authStore.updateMemberRole(admin.user, 1, 5, 'super_admin'),
      (err) => err.status === 403
    );

    // Demo login remains ENABLED by default in production when env vars are missing
    process.env.NODE_ENV = 'production';
    delete process.env.DEMO_ACCOUNT_ENABLED;
    delete process.env.DEMO_MODE;
    assert.equal(authStore.getDemoConfig().enabled, true);
    assert.equal(authStore.getDemoConfig().accounts.length, 3);
    assert.equal(authStore.demoLogin('manager').user.role, 'project_manager');

    // Explicit DEMO_ACCOUNT_ENABLED=false disables demo login
    process.env.DEMO_ACCOUNT_ENABLED = 'false';
    assert.equal(authStore.getDemoConfig().enabled, false);
    assert.throws(
      () => authStore.demoLogin('admin'),
      (err) => err.status === 403
    );

    // Explicit legacy DEMO_MODE=false also disables when DEMO_ACCOUNT_ENABLED is unset
    delete process.env.DEMO_ACCOUNT_ENABLED;
    process.env.DEMO_MODE = 'false';
    assert.equal(authStore.getDemoConfig().enabled, false);
  } finally {
    if (prevEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevEnv;
    if (prevDemo === undefined) delete process.env.DEMO_MODE;
    else process.env.DEMO_MODE = prevDemo;
    if (prevDemoEnabled === undefined) delete process.env.DEMO_ACCOUNT_ENABLED;
    else process.env.DEMO_ACCOUNT_ENABLED = prevDemoEnabled;
  }
});

test('Express authRouter enforces 401 without token, HttpOnly refresh cookie, and CSRF check', async () => {
  const { authStore } = makeAuthEnv();
  const app = express();
  app.use(express.json());
  const allowedOrigins = new Set(['http://localhost:3000']);
  app.use('/api', createAuthMiddleware(authStore));
  mountAuthRoutes(app, authStore, { allowedOrigins });
  app.use(createSafeErrorHandler());

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. /api/auth/me without token -> 401
    const meRes = await fetch(`${base}/api/auth/me`);
    assert.equal(meRes.status, 401);

    // 2. Register and login
    await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: 'Eli Vance',
        email: 'eli@example.com',
        username: 'eli.vance',
        password: 'StrongPassword!0',
        confirm_password: 'StrongPassword!0',
        accepted_terms: true,
      }),
    });

    const loginRes = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'eli@example.com', password: 'StrongPassword!0' }),
    });
    assert.equal(loginRes.status, 200);
    const setCookie = loginRes.headers.get('set-cookie') || '';
    assert.ok(setCookie.includes(`${REFRESH_COOKIE_NAME}=`));
    assert.ok(/HttpOnly/i.test(setCookie));

    const loginData = await loginRes.json();
    const cookiePair = setCookie.split(';')[0];

    // 3. Authenticated /api/auth/me succeeds
    const authedMe = await fetch(`${base}/api/auth/me`, {
      headers: { Authorization: `Bearer ${loginData.access_token}` },
    });
    assert.equal(authedMe.status, 200);

    // 4. Cross-site refresh without X-Requested-With header -> 403
    const csrfRes = await fetch(`${base}/api/auth/refresh`, {
      method: 'POST',
      headers: {
        Cookie: cookiePair,
        Origin: 'https://evil.example.net',
      },
    });
    assert.equal(csrfRes.status, 403);

    // 5. Same-app refresh succeeds and rotates cookie
    const refreshRes = await fetch(`${base}/api/auth/refresh`, {
      method: 'POST',
      headers: {
        Cookie: cookiePair,
        'X-Requested-With': 'TeamFlow-App',
      },
    });
    assert.equal(refreshRes.status, 200);
    const refreshed = await refreshRes.json();
    assert.ok(refreshed.access_token);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
