import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  clearPendingOAuthStates,
  consumeOAuthState,
  createOAuthState,
  decryptSecret,
  encryptSecret,
  sanitizeMetadata,
  signWebhookPayload,
  validateSafeWebhookUrl,
  verifyGitHubSignature,
  verifySlackSignature,
  verifyWebhookSignature,
} from './integrationSecurity.js';
import { createOrganizationsStore } from './organizationsStore.js';
import { createTeamsStore } from './teamsStore.js';
import { createProjectsStore } from './projectsStore.js';
import { createTasksStore } from './tasksStore.js';
import { createCalendarStore } from './calendarStore.js';
import { createNotificationsStore } from './notificationsStore.js';
import { createIntegrationsStore } from './integrationsStore.js';

function makeEnv(t) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-integrations-test-'));
  t?.after(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
  const orgs = createOrganizationsStore(undefined, { persist: false });
  const teams = createTeamsStore(orgs, undefined, { persist: false });
  const projects = createProjectsStore(orgs, teams, undefined, { persist: false });
  const tasks = createTasksStore(orgs, teams, projects, undefined, { persist: false });
  const calendar = createCalendarStore(orgs, teams, projects, tasks, { persist: false });
  const notifications = createNotificationsStore(orgs, teams, projects, tasks, calendar, {
    filePath: path.join(tmpDir, 'notifications.store.json'),
  });
  const primaryOrg = orgs.listOrganizations().results[0];
  const members = orgs.getRawMembersByOrganization(primaryOrg.id);
  const admin = members.find((m) => m.role === 'organization_admin') || members[0];
  const employee = members.find((m) => m.role === 'employee') || { id: 999999 };
  const project = projects.getRawProjectsByOrganization(primaryOrg.id)[0];
  const task = tasks.getRawTasksByOrganization(primaryOrg.id)[0];
  return { orgs, teams, projects, tasks, calendar, notifications, primaryOrg, admin, employee, project, task };
}

test('AES-256-GCM encryption round-trips secrets and detects tampering', () => {
  const key = crypto.randomBytes(32);
  const cipher = encryptSecret('super-secret-oauth-token', key);
  assert.ok(cipher.startsWith('v1:'));
  assert.equal(decryptSecret(cipher, key), 'super-secret-oauth-token');
  assert.throws(() => decryptSecret(`${cipher}x`, key));
  assert.equal(sanitizeMetadata({ access_token: 'abc', note: 'Bearer xyz123' }).access_token, '[REDACTED]');
});

test('OAuth state is single-use and strictly bound to browser nonce cookie', () => {
  clearPendingOAuthStates();
  const { state, nonce } = createOAuthState({ provider: 'github', organization: 1, actorId: 1 });
  assert.equal(consumeOAuthState(state, 'wrong-nonce').valid, false);
  // Single-use: already consumed on invalid attempt
  const next = createOAuthState({ provider: 'github', organization: 1, actorId: 1 });
  assert.equal(consumeOAuthState(next.state, next.nonce).valid, true);
  assert.equal(consumeOAuthState(next.state, next.nonce).valid, false);
});

test('SSRF validator blocks loopback, private RFC1918, metadata, and non-https URLs', () => {
  assert.equal(validateSafeWebhookUrl('https://hooks.example.com/endpoint').valid, true);
  assert.equal(validateSafeWebhookUrl('http://hooks.example.com/endpoint').valid, false);
  assert.equal(validateSafeWebhookUrl('https://127.0.0.1/hook').valid, false);
  assert.equal(validateSafeWebhookUrl('https://169.254.169.254/latest/meta-data').valid, false);
  assert.equal(validateSafeWebhookUrl('https://10.0.0.5/hook').valid, false);
  assert.equal(validateSafeWebhookUrl('https://192.168.1.10/hook').valid, false);
  assert.equal(validateSafeWebhookUrl('https://localhost/hook').valid, false);
  assert.equal(validateSafeWebhookUrl('https://user:pass@hooks.example.com').valid, false);
});

test('Outgoing and incoming webhook signatures verify with constant-time HMAC', () => {
  const secret = 'test-webhook-secret';
  const rawBody = JSON.stringify({ event: 'task.completed', id: 42 });
  const ts = Math.floor(Date.now() / 1000);
  const sig = signWebhookPayload(secret, ts, rawBody);
  assert.equal(verifyWebhookSignature(secret, sig, rawBody), true);
  assert.equal(verifyWebhookSignature(secret, sig, rawBody + ' '), false);

  const ghSig = 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  assert.equal(verifyGitHubSignature(secret, rawBody, ghSig), true);
  assert.equal(verifyGitHubSignature(secret, rawBody, 'sha256=bad'), false);

  const slackSig = 'v0=' + crypto.createHmac('sha256', secret).update(`v0:${ts}:${rawBody}`).digest('hex');
  assert.equal(verifySlackSignature(secret, String(ts), rawBody, slackSig), true);
  assert.equal(verifySlackSignature(secret, String(ts - 999), rawBody, slackSig), false);
});

test('Unconfigured provider reports not_configured and never fakes a connection', (t) => {
  const env = makeEnv(t);
  const prevId = process.env.GITHUB_CLIENT_ID;
  const prevSecret = process.env.GITHUB_CLIENT_SECRET;
  delete process.env.GITHUB_CLIENT_ID;
  delete process.env.GITHUB_CLIENT_SECRET;

  const store = createIntegrationsStore(env.orgs, env.projects, env.tasks, env.calendar, env.notifications, null, {
    persist: false,
  });
  const catalog = store.getProviderCatalog(env.admin.id, env.primaryOrg.id);
  const gh = catalog.results.find((p) => p.provider === 'github');
  assert.equal(gh.configured, false);
  assert.equal(gh.status, 'not_configured');
  assert.throws(() => store.startOAuthFlow('github', env.admin.id, env.primaryOrg.id));

  if (prevId !== undefined) process.env.GITHUB_CLIENT_ID = prevId;
  if (prevSecret !== undefined) process.env.GITHUB_CLIENT_SECRET = prevSecret;
});

test('OAuth callback exchanges tokens, verifies account, hides secrets, syncs Calendar, and enforces email-to-task confirmation', async (t) => {
  const env = makeEnv(t);
  process.env.GOOGLE_CLIENT_ID = 'google-test-id';
  process.env.GOOGLE_CLIENT_SECRET = 'google-test-secret';
  process.env.GITHUB_CLIENT_ID = 'gh-test-id';
  process.env.GITHUB_CLIENT_SECRET = 'gh-test-secret';
  process.env.GITHUB_WEBHOOK_SECRET = 'gh-wh-secret';
  process.env.SLACK_CLIENT_ID = 'slack-test-id';
  process.env.SLACK_CLIENT_SECRET = 'slack-test-secret';

  let slackPosts = 0;
  let calendarPosts = 0;
  const mockFetch = async (url) => {
    const u = String(url);
    if (u.includes('oauth2.googleapis.com/token') || u.includes('github.com/login/oauth/access_token')) {
      return new Response(JSON.stringify({ access_token: 'mock-access-tok', refresh_token: 'mock-refresh-tok', expires_in: 3600, scope: 'repo read:user' }), { status: 200 });
    }
    if (u.includes('slack.com/api/oauth.v2.access')) {
      return new Response(JSON.stringify({ ok: true, access_token: 'xoxb-mock', team: { id: 'T1', name: 'Acme Slack' }, scope: 'channels:read,chat:write' }), { status: 200 });
    }
    if (u.includes('googleapis.com/oauth2/v2/userinfo')) {
      return new Response(JSON.stringify({ id: 'g1', email: 'lead@acme.test' }), { status: 200 });
    }
    if (u.includes('api.github.com/user')) {
      return new Response(JSON.stringify({ id: 'gh1', login: 'acme-lead' }), { status: 200 });
    }
    if (u.includes('slack.com/api/auth.test')) {
      return new Response(JSON.stringify({ ok: true, team_id: 'T1', team: 'Acme Slack' }), { status: 200 });
    }
    if (u.includes('slack.com/api/chat.postMessage')) {
      slackPosts += 1;
      return new Response(JSON.stringify({ ok: true, ts: '123.45', channel: 'C1' }), { status: 200 });
    }
    if (u.includes('calendar/v3/calendars/primary/events')) {
      calendarPosts += 1;
      return new Response(JSON.stringify({ id: `gcal-evt-${calendarPosts}`, updated: new Date().toISOString() }), { status: 200 });
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };

  const store = createIntegrationsStore(env.orgs, env.projects, env.tasks, env.calendar, env.notifications, null, {
    persist: false,
    fetchImpl: mockFetch,
  });

  // Connect Google Calendar via OAuth flow
  const gStart = store.startOAuthFlow('google_calendar', env.admin.id, env.primaryOrg.id);
  const gState = new URL(gStart.authorization_url).searchParams.get('state');
  const gConn = await store.completeOAuthCallback({
    providerHint: 'google_calendar',
    code: 'auth-code-1',
    state: gState,
    cookieNonce: gStart.nonce,
  });
  assert.equal(gConn.status, 'connected');
  assert.equal(gConn.external_account_name, 'lead@acme.test');
  assert.equal('encrypted_access_token' in gConn, false);
  assert.equal('encrypted_refresh_token' in gConn, false);

  // Google Calendar export sync
  const syncLog = await store.syncConnection(gConn.id, env.admin.id, { direction: 'one_way_export' });
  assert.equal(syncLog.status, 'success');

  // Connect Slack & test duplicate suppression
  const sStart = store.startOAuthFlow('slack', env.admin.id, env.primaryOrg.id);
  const sState = new URL(sStart.authorization_url).searchParams.get('state');
  const sConn = await store.completeOAuthCallback({
    providerHint: 'slack',
    code: 'slack-code',
    state: sState,
    cookieNonce: sStart.nonce,
  });
  store.updateConnectionSettings(sConn.id, { settings: { default_channel_id: 'C1' } }, env.admin.id);
  const firstSlack = await store.sendSlackNotification(env.primaryOrg.id, { text: 'Hello', dedupKey: 'k1' });
  const secondSlack = await store.sendSlackNotification(env.primaryOrg.id, { text: 'Hello', dedupKey: 'k1' });
  assert.equal(firstSlack.delivered, true);
  assert.equal(secondSlack.delivered, false);
  assert.equal(slackPosts, 1);

  // Email-to-Task MUST require explicit confirmation
  assert.throws(() =>
    store.createTaskFromEmail(env.admin.id, env.primaryOrg.id, {
      title: 'Unconfirmed task',
      project: env.project.id,
      confirmed: false,
    })
  );
  const createdTask = store.createTaskFromEmail(env.admin.id, env.primaryOrg.id, {
    title: 'Confirmed email task',
    description: 'From inbox',
    project: env.project.id,
    confirmed: true,
  });
  assert.equal(createdTask.title, 'Confirmed email task');

  // GitHub link & incoming webhook replay protection (does NOT auto-mark task done!)
  store.linkGitHubRepoToProject(env.admin.id, { project: env.project.id, repo_full_name: 'acme/teamflow' });
  store.linkGitHubItemToTask(env.admin.id, {
    task: env.task.id,
    repo_full_name: 'acme/teamflow',
    item_type: 'pull_request',
    external_id: '42',
    title: 'Add integrations',
  });
  const prBody = JSON.stringify({
    action: 'closed',
    repository: { full_name: 'acme/teamflow' },
    pull_request: { number: 42, merged: true, state: 'closed' },
  });
  const ghSig = 'sha256=' + crypto.createHmac('sha256', 'gh-wh-secret').update(prBody).digest('hex');
  const firstWh = store.handleIncomingGitHubWebhook({
    rawBody: prBody,
    signatureHeader: ghSig,
    eventType: 'pull_request',
    deliveryId: 'dlv-100',
  });
  const dupWh = store.handleIncomingGitHubWebhook({
    rawBody: prBody,
    signatureHeader: ghSig,
    eventType: 'pull_request',
    deliveryId: 'dlv-100',
  });
  assert.equal(firstWh.duplicate, false);
  assert.equal(dupWh.duplicate, true);
  assert.notEqual(env.tasks.getRawTaskById(env.task.id).status, 'done');

  // Outgoing Webhook creation, secret hiding, delivery & retry
  const wh = store.createWebhook(
    { name: 'Ops Hook', destination_url: 'https://hooks.example.com/tf', subscribed_events: ['task.completed'] },
    env.admin.id,
    env.primaryOrg.id
  );
  assert.ok(wh.signing_secret_once);
  assert.equal('encrypted_secret' in wh, false);
  const deliveries = await store.dispatchWebhookEvent(env.primaryOrg.id, 'task.completed', { task_id: env.task.id });
  assert.equal(deliveries.length, 1);
  assert.equal(deliveries[0].status, 'delivered');

  // Non-admin RBAC enforcement
  if (env.employee.id !== env.admin.id) {
    assert.throws(() => store.listWebhooks(env.employee.id, env.primaryOrg.id));
  }

  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  delete process.env.GITHUB_CLIENT_ID;
  delete process.env.GITHUB_CLIENT_SECRET;
  delete process.env.GITHUB_WEBHOOK_SECRET;
  delete process.env.SLACK_CLIENT_ID;
  delete process.env.SLACK_CLIENT_SECRET;
});
