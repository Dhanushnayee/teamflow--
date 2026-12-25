import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createOrganizationsStore } from './organizationsStore.js';
import { createOrganizationsRouter } from './organizationsRouter.js';
import { createTeamsStore } from './teamsStore.js';
import { createTeamsRouter } from './teamsRouter.js';
import { createProjectsStore } from './projectsStore.js';
import { createProjectsRouter } from './projectsRouter.js';
import { createAnalyticsStore } from './analyticsStore.js';
import { createAnalyticsRouter, createReportsRouter } from './analyticsRouter.js';
import { createTasksStore } from './tasksStore.js';
import { createCalendarStore } from './calendarStore.js';
import { createNotificationsStore } from './notificationsStore.js';
import { createAuthStore } from './authStore.js';
import { createAuthMiddleware, mountAuthRoutes } from './authRouter.js';

function startTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'teamflow-rbac-'));
  const organizationsStore = createOrganizationsStore(path.join(tmpDir, 'orgs.json'));
  const org2 = organizationsStore.createOrganization({
    name: 'Secondary Org',
    email: 'admin@secondary.example.com',
  });
  const teamsStore = createTeamsStore(organizationsStore, path.join(tmpDir, 'teams.json'));
  const projectsStore = createProjectsStore(organizationsStore, teamsStore, path.join(tmpDir, 'projects.json'));
  const tasksStore = createTasksStore(organizationsStore, teamsStore, projectsStore, path.join(tmpDir, 'tasks.json'));
  const calendarStore = createCalendarStore(organizationsStore, teamsStore, projectsStore, tasksStore, path.join(tmpDir, 'calendar.json'));
  const notificationsStore = createNotificationsStore(organizationsStore, teamsStore, projectsStore, tasksStore, calendarStore, path.join(tmpDir, 'notifs.json'));
  const analyticsStore = createAnalyticsStore(organizationsStore, teamsStore, projectsStore, tasksStore, calendarStore, notificationsStore, path.join(tmpDir, 'analytics.json'));
  const authStore = createAuthStore(organizationsStore, { filePath: path.join(tmpDir, 'auth.json'), persist: false, jwtSecret: 'test-rbac-secret' });

  const app = express();
  app.use(express.json());
  app.use('/api', createAuthMiddleware(authStore));
  mountAuthRoutes(app, authStore);
  app.use('/api/organizations', createOrganizationsRouter(organizationsStore));
  app.use('/api/teams', createTeamsRouter(teamsStore));
  app.use('/api/projects', createProjectsRouter(projectsStore));
  app.use('/api/analytics', createAnalyticsRouter(analyticsStore));
  app.use('/api/reports', createReportsRouter(analyticsStore));
  app.use((err, _req, res, _next) => {
    res.status(err.status || 500).json({ message: err.message });
  });

  const server = http.createServer(app);
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        org2,
        organizationsStore,
        close: () =>
          new Promise((r) => {
            server.close(() => {
              fs.rmSync(tmpDir, { recursive: true, force: true });
              r();
            });
          }),
      });
    });
  });
}

async function api(baseUrl, path, { method = 'GET', token = null, body = undefined } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

test('demo accounts have distinct identities, roles, permissions, and /api/auth/me payload', async () => {
  const env = await startTestServer();
  try {
    const adminLogin = await api(env.baseUrl, '/api/auth/demo-login', { method: 'POST', body: { role: 'admin' } });
    const managerLogin = await api(env.baseUrl, '/api/auth/demo-login', { method: 'POST', body: { role: 'manager' } });
    const employeeLogin = await api(env.baseUrl, '/api/auth/demo-login', { method: 'POST', body: { role: 'employee' } });

    assert.equal(adminLogin.status, 200);
    assert.equal(managerLogin.status, 200);
    assert.equal(employeeLogin.status, 200);

    const ids = new Set([adminLogin.data.user.id, managerLogin.data.user.id, employeeLogin.data.user.id]);
    assert.equal(ids.size, 3);
    assert.equal(adminLogin.data.user.role, 'organization_admin');
    assert.equal(managerLogin.data.user.role, 'project_manager');
    assert.equal(employeeLogin.data.user.role, 'employee');

    const adminMe = await api(env.baseUrl, '/api/auth/me', { token: adminLogin.data.access_token });
    const managerMe = await api(env.baseUrl, '/api/auth/me', { token: managerLogin.data.access_token });
    const empMe = await api(env.baseUrl, '/api/auth/me', { token: employeeLogin.data.access_token });

    assert.ok(adminMe.data.user.permissions.includes('integrations.manage'));
    assert.ok(adminMe.data.user.permissions.includes('organization.settings.manage'));
    assert.equal(managerMe.data.user.permissions.includes('integrations.manage'), false);
    assert.equal(managerMe.data.user.permissions.includes('organization.settings.manage'), false);
    assert.ok(managerMe.data.user.permissions.includes('analytics.view'));
    assert.equal(empMe.data.user.permissions.includes('analytics.view'), false);
    assert.equal(empMe.data.user.permissions.includes('project.create'), false);
    assert.equal(empMe.data.user.permissions.includes('team.create'), false);
    assert.ok(adminMe.data.user.organization_name.length > 0);
  } finally {
    await env.close();
  }
});

test('backend enforces 403 for unauthorized role actions and cross-organization access', async () => {
  const env = await startTestServer();
  try {
    const adminLogin = await api(env.baseUrl, '/api/auth/demo-login', { method: 'POST', body: { role: 'admin' } });
    const managerLogin = await api(env.baseUrl, '/api/auth/demo-login', { method: 'POST', body: { role: 'manager' } });
    const empLogin = await api(env.baseUrl, '/api/auth/demo-login', { method: 'POST', body: { role: 'employee' } });

    const adminToken = adminLogin.data.access_token;
    const managerToken = managerLogin.data.access_token;
    const empToken = empLogin.data.access_token;

    // Employee blocked from org updates, employee admin, create project/team, analytics & reports
    assert.equal((await api(env.baseUrl, '/api/organizations/1', { method: 'PATCH', token: empToken, body: { name: 'Hack' } })).status, 403);
    assert.equal((await api(env.baseUrl, '/api/organizations/1/employees', { method: 'POST', token: empToken, body: { full_name: 'X' } })).status, 403);
    assert.equal((await api(env.baseUrl, '/api/projects', { method: 'POST', token: empToken, body: { organization: 1, name: 'No', project_key: 'NO' } })).status, 403);
    assert.equal((await api(env.baseUrl, '/api/teams', { method: 'POST', token: empToken, body: { organization: 1, name: 'No' } })).status, 403);
    assert.equal((await api(env.baseUrl, '/api/analytics/overview?organization=1', { token: empToken })).status, 403);
    assert.equal((await api(env.baseUrl, '/api/reports?organization=1', { token: empToken })).status, 403);

    // Manager blocked from org updates and employee admin mutations
    assert.equal((await api(env.baseUrl, '/api/organizations/1', { method: 'PATCH', token: managerToken, body: { name: 'Hack' } })).status, 403);
    assert.equal((await api(env.baseUrl, '/api/organizations/1/employees', { method: 'POST', token: managerToken, body: { full_name: 'X' } })).status, 403);
    // Manager allowed to read analytics
    assert.equal((await api(env.baseUrl, '/api/analytics/overview?organization=1', { token: managerToken })).status, 200);

    // Cross-organization URL ID access blocked even for Org 1 Admin
    assert.equal((await api(env.baseUrl, `/api/organizations/${env.org2.id}`, { token: adminToken })).status, 403);
    assert.equal((await api(env.baseUrl, `/api/organizations/${env.org2.id}/employees`, { token: empToken })).status, 403);
    assert.equal((await api(env.baseUrl, `/api/projects?organization=${env.org2.id}`, { token: managerToken })).status, 403);
    assert.equal((await api(env.baseUrl, `/api/teams?organization=${env.org2.id}`, { token: adminToken })).status, 403);
    assert.equal((await api(env.baseUrl, '/api/organizations', { token: adminToken })).data.results.length, 1);
  } finally {
    await env.close();
  }
});
