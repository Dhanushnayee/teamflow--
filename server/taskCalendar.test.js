import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import { createOrganizationsStore } from './organizationsStore.js';
import { createTeamsStore } from './teamsStore.js';
import { createProjectsStore } from './projectsStore.js';
import { createTasksStore } from './tasksStore.js';
import { createTasksRouter } from './tasksRouter.js';

function createFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'teamflow-tcal-'));
  const orgs = createOrganizationsStore(path.join(dir, 'orgs.json'), { persist: false });
  const teams = createTeamsStore(orgs, path.join(dir, 'teams.json'), { persist: false });
  const projects = createProjectsStore(orgs, teams, path.join(dir, 'projects.json'), {
    persist: false,
  });
  const tasks = createTasksStore(orgs, teams, projects, path.join(dir, 'tasks.json'), {
    persist: false,
    uploadsDir: path.join(dir, 'uploads'),
  });

  // Add second organization for cross-org isolation assertions
  const org2 = orgs.createOrganization({
    name: 'Other Corp',
    email: 'admin@othercorp.local',
    industry: 'Finance',
  });
  const org2Admin = orgs.createEmployee(org2.id, {
    employee_id: 'OC-1001',
    full_name: 'Other Admin',
    email: 'other.admin@othercorp.local',
    job_title: 'Director',
    department: 'Operations',
    joined_at: '2026-01-10',
    role: 'organization_admin',
    status: 'active',
  });

  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const mockRole = req.headers['x-test-role'];
    const mockActor = req.headers['x-test-actor'];
    const mockOrg = req.headers['x-test-org'];
    if (mockRole && mockActor) {
      req.user = {
        id: Number(mockActor),
        role: String(mockRole),
        membership_id: Number(mockActor),
        organization_id: Number(mockOrg || 1),
        is_super_admin: false,
        memberships: [{ organization_id: Number(mockOrg || 1), role: String(mockRole) }],
      };
    }
    next();
  });
  app.use('/api/tasks', createTasksRouter(tasks));

  const server = http.createServer(app);
  return new Promise((resolve) => {
    server.listen(0, () => {
      const port = server.address().port;
      const request = async (method, urlPath, headers = {}, body = null) => {
        const res = await fetch(`http://127.0.0.1:${port}${urlPath}`, {
          method,
          headers: {
            'Content-Type': 'application/json',
            ...headers,
          },
          body: body ? JSON.stringify(body) : undefined,
        });
        const text = await res.text();
        return {
          status: res.status,
          data: text ? JSON.parse(text) : null,
        };
      };
      resolve({
        orgs,
        teams,
        projects,
        tasks,
        org2,
        org2Admin,
        request,
        cleanup: () => {
          server.close();
          fs.rmSync(dir, { recursive: true, force: true });
        },
      });
    });
  });
}

test('Task Calendar enforces Admin, Manager, Employee, and cross-organization RBAC server-side', async () => {
  const fx = await createFixture();
  try {
    const adminHeaders = { 'x-test-role': 'organization_admin', 'x-test-actor': '1', 'x-test-org': '1' };
    const managerHeaders = { 'x-test-role': 'project_manager', 'x-test-actor': '7', 'x-test-org': '1' };
    const employeeHeaders = { 'x-test-role': 'employee', 'x-test-actor': '5', 'x-test-org': '1' };
    const org2Headers = {
      'x-test-role': 'organization_admin',
      'x-test-actor': String(fx.org2Admin.id),
      'x-test-org': String(fx.org2.id),
    };

    // Admin sees full org 1 task calendar with all filter permissions
    const adminCal = await fx.request('GET', '/api/tasks/calendar?organization=1', adminHeaders);
    assert.equal(adminCal.status, 200);
    assert.ok(adminCal.data.count >= 14);
    assert.equal(adminCal.data.count, adminCal.data.summary.total);
    assert.equal(adminCal.data.scope.role_tier, 'admin');
    assert.equal(adminCal.data.scope.can_create, true);
    assert.equal(adminCal.data.scope.can_filter_team, true);
    assert.equal(adminCal.data.scope.can_filter_assignee, true);

    // Manager (Rohan id=7: team 4, projects 1 & 3) sees ONLY authorized subset
    const mgrCal = await fx.request('GET', '/api/tasks/calendar?organization=1', managerHeaders);
    assert.equal(mgrCal.status, 200);
    assert.ok(mgrCal.data.count > 0 && mgrCal.data.count < adminCal.data.count);
    assert.equal(mgrCal.data.scope.role_tier, 'manager');
    assert.equal(mgrCal.data.scope.can_create, true);
    for (const t of mgrCal.data.results) {
      const authorized =
        t.team === 4 || t.project === 1 || t.project === 3 || t.assignee === 7 || t.created_by === 7;
      assert.equal(authorized, true, `Manager leaked unauthorized task ${t.task_key}`);
    }

    // Employee (David id=5: team 5, project 4) sees ONLY assigned/created/project 4 tasks
    const empCal = await fx.request('GET', '/api/tasks/calendar?organization=1', employeeHeaders);
    assert.equal(empCal.status, 200);
    assert.ok(empCal.data.count > 0 && empCal.data.count < mgrCal.data.count);
    assert.equal(empCal.data.scope.role_tier, 'employee');
    assert.equal(empCal.data.scope.can_create, false);
    assert.equal(empCal.data.scope.can_filter_team, false);
    assert.equal(empCal.data.scope.can_filter_assignee, false);
    for (const t of empCal.data.results) {
      const authorized = t.assignee === 5 || t.created_by === 5 || t.project === 4;
      assert.equal(authorized, true, `Employee leaked unauthorized task ${t.task_key}`);
    }

    // Employee cannot read unrelated private task via direct ID
    const restrictedTask = adminCal.data.results.find(
      (t) => t.project === 2 && t.assignee !== 5 && t.created_by !== 5
    );
    assert.ok(restrictedTask);
    const empReadRestricted = await fx.request(
      'GET',
      `/api/tasks/${restrictedTask.id}`,
      employeeHeaders
    );
    assert.equal(empReadRestricted.status, 403);

    // Employee cannot reschedule due date even on own assigned task (403)
    const empOwnTask = empCal.data.results.find((t) => t.assignee === 5);
    assert.ok(empOwnTask);
    const empReschedule = await fx.request(
      'PATCH',
      `/api/tasks/${empOwnTask.id}`,
      employeeHeaders,
      { due_date: '2027-01-15' }
    );
    assert.equal(empReschedule.status, 403);

    // Employee CAN update status on own assigned task (200)
    const empStatusUpdate = await fx.request(
      'PATCH',
      `/api/tasks/${empOwnTask.id}/status`,
      employeeHeaders,
      { status: empOwnTask.status === 'in_progress' ? 'in_review' : 'in_progress' }
    );
    assert.equal(empStatusUpdate.status, 200);

    // Manager CANNOT create task in unauthorized project (project 2)
    const mgrCreateDenied = await fx.request('POST', '/api/tasks', managerHeaders, {
      organization: 1,
      project: 2,
      team: 2,
      title: 'Unauthorized Task Attempt',
    });
    assert.equal(mgrCreateDenied.status, 403);

    // Admin reschedules a task and change persists across reads
    const rescheduled = await fx.request(
      'PATCH',
      `/api/tasks/${restrictedTask.id}`,
      adminHeaders,
      { due_date: '2027-01-20' }
    );
    assert.equal(rescheduled.status, 200);
    assert.equal(rescheduled.data.due_date, '2027-01-20');

    const reread = await fx.request('GET', `/api/tasks/${restrictedTask.id}`, adminHeaders);
    assert.equal(reread.status, 200);
    assert.equal(reread.data.due_date, '2027-01-20');

    // Cross-organization isolation: org 2 cannot query org 1 calendar or read org 1 tasks
    const crossOrgCal = await fx.request('GET', '/api/tasks/calendar?organization=1', org2Headers);
    assert.equal(crossOrgCal.status, 403);
    const crossOrgTask = await fx.request('GET', `/api/tasks/${restrictedTask.id}`, org2Headers);
    assert.equal(crossOrgTask.status, 403);
  } finally {
    fx.cleanup();
  }
});
