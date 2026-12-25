import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createOrganizationsStore } from './organizationsStore.js';
import { createTeamsStore } from './teamsStore.js';
import { createProjectsStore } from './projectsStore.js';
import { createTasksStore } from './tasksStore.js';
import { createCalendarStore } from './calendarStore.js';
import { createNotificationsStore } from './notificationsStore.js';
import { createAnalyticsStore } from './analyticsStore.js';
import {
  sanitizeCell,
  escapeCsvValue,
  resolveSafeReportPath,
} from './analyticsExport.js';

function createTempAnalyticsEnv() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tf-analytics-test-'));
  const orgs = createOrganizationsStore(path.join(dir, 'orgs.json'), { persist: false });
  const teams = createTeamsStore(orgs, path.join(dir, 'teams.json'), { persist: false });
  const projects = createProjectsStore(orgs, teams, path.join(dir, 'projects.json'), { persist: false });
  const tasks = createTasksStore(orgs, teams, projects, path.join(dir, 'tasks.json'), { persist: false });
  const calendar = createCalendarStore(orgs, teams, projects, tasks, {
    filePath: path.join(dir, 'calendar.json'),
    persist: true,
  });
  const notifications = createNotificationsStore(orgs, teams, projects, tasks, calendar, {
    filePath: path.join(dir, 'notifications.json'),
  });
  const reportsDir = path.join(dir, 'reports');
  const analytics = createAnalyticsStore(
    orgs,
    teams,
    projects,
    tasks,
    calendar,
    notifications,
    {
      filePath: path.join(dir, 'reports.json'),
      reportsDir,
      persist: true,
    }
  );
  return { dir, reportsDir, orgs, teams, projects, tasks, calendar, notifications, analytics };
}

test('export security helpers neutralize formula injection and confine file paths', () => {
  assert.equal(sanitizeCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(sanitizeCell('+cmd|calc'), "'+cmd|calc");
  assert.equal(sanitizeCell('-10+20'), "'-10+20");
  assert.equal(sanitizeCell('@HYPERLINK("x")'), "'@HYPERLINK(\"x\")");
  assert.equal(sanitizeCell(42), 42);
  assert.equal(escapeCsvValue('=1+1'), "'=1+1");
  assert.equal(escapeCsvValue('Alpha, "Beta"'), '"Alpha, ""Beta"""');

  const baseDir = path.resolve(os.tmpdir(), 'tf-safe-reports');
  const safePath = resolveSafeReportPath(baseDir, '../secret/../../evil.csv');
  assert.equal(path.dirname(safePath), baseDir);
  assert.equal(path.basename(safePath), 'evil.csv');
});

test('analytics computes real overview, project, task, team, employee, time, and activity metrics', () => {
  const { dir, orgs, analytics } = createTempAnalyticsEnv();
  try {
    const members = orgs.getRawMembersByOrganization(1);
    const admin = members.find((m) => m.role === 'organization_admin') || members[0];

    const overview = analytics.getOverview({ organization: 1 }, admin.id);
    assert.ok(overview.totals.total_organizations >= 1);
    assert.ok(overview.totals.total_employees >= 1);
    assert.ok(overview.totals.total_teams >= 1);
    assert.ok(overview.totals.total_projects >= 1);
    assert.ok(overview.totals.total_tasks >= 1);
    assert.ok(overview.formulas.avg_task_completion_rate);

    const projectAnalytics = analytics.getProjectAnalytics({ organization: 1 }, admin.id);
    assert.ok(Array.isArray(projectAnalytics.projects));
    assert.ok(Array.isArray(projectAnalytics.status_distribution));

    const taskAnalytics = analytics.getTaskAnalytics({ organization: 1, granularity: 'weekly' }, admin.id);
    assert.ok(Array.isArray(taskAnalytics.status_distribution));
    assert.ok(Array.isArray(taskAnalytics.priority_distribution));
    assert.ok(Array.isArray(taskAnalytics.completion_trends));

    const teamAnalytics = analytics.getTeamAnalytics({ organization: 1 }, admin.id);
    assert.ok(Array.isArray(teamAnalytics.teams));

    const employeeAnalytics = analytics.getEmployeeAnalytics(
      { organization: 1, min_sample_tasks: 999 },
      admin.id
    );
    assert.ok(Array.isArray(employeeAnalytics.employees));
    assert.ok(
      employeeAnalytics.employees.every((e) => e.workload_status === 'insufficient_data'),
      'Expected insufficient_data when assigned count is below min_sample_tasks'
    );

    const timeAnalytics = analytics.getTimeAndDeadlineAnalytics({ organization: 1 }, admin.id);
    assert.ok(timeAnalytics.summary);
    assert.ok(timeAnalytics.formulas.time_variance_hours);

    const activityAnalytics = analytics.getActivityAnalytics({ organization: 1 }, admin.id);
    assert.ok(activityAnalytics.categories && typeof activityAnalytics.categories === 'object');
    assert.ok(Array.isArray(activityAnalytics.results));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('analytics enforces cross-org isolation and sensitive report RBAC', async () => {
  const { dir, orgs, analytics } = createTempAnalyticsEnv();
  try {
    const members = orgs.getRawMembersByOrganization(1);
    const admin = members.find((m) => m.role === 'organization_admin') || members[0];
    const regularEmployee = orgs.createEmployee(1, {
      employee_id: 'EMP-901',
      full_name: 'Regular Member',
      email: 'regular.member@example.com',
      job_title: 'Engineer',
      department: 'Engineering',
      role: 'employee',
      joined_at: '2026-01-15',
    });

    const otherOrg = orgs.createOrganization({ name: 'Other Org', email: 'other@test.dev' });
    const outsider = orgs.createEmployee(otherOrg.id, {
      employee_id: 'OTH-1',
      full_name: 'Outside User',
      email: 'outsider@example.com',
      job_title: 'Admin',
      department: 'Ops',
      role: 'organization_admin',
      joined_at: '2026-01-15',
    });

    assert.throws(
      () => analytics.getOverview({ organization: 1 }, outsider.id),
      (err) => err.status === 403
    );
    await assert.rejects(
      () =>
        analytics.generateReport(
          { organization: 1, report_type: 'employee_workload', export_format: 'csv' },
          regularEmployee.id
        ),
      (err) => err.status === 403
    );
    await assert.rejects(
      () =>
        analytics.generateReport(
          { organization: 1, report_type: 'time_tracking', export_format: 'csv' },
          regularEmployee.id
        ),
      (err) => err.status === 403
    );

    const sensitive = await analytics.generateReport(
      { organization: 1, report_type: 'organization_summary', export_format: 'csv' },
      admin.id
    );
    assert.throws(
      () => analytics.getReport(sensitive.id, regularEmployee.id),
      (err) => err.status === 403
    );
    assert.throws(
      () => analytics.getReportForDownload(sensitive.id, outsider.id),
      (err) => err.status === 403
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('report generation produces valid non-empty CSV, XLSX, and PDF files', async () => {
  const { dir, orgs, analytics } = createTempAnalyticsEnv();
  try {
    const admin = orgs.getRawMembersByOrganization(1)[0];

    const csvReport = await analytics.generateReport(
      {
        organization: 1,
        report_type: 'project_performance',
        export_format: 'csv',
        title: 'Projects CSV Export',
      },
      admin.id
    );
    const csvDownload = analytics.getReportForDownload(csvReport.id, admin.id);
    const csvText = fs.readFileSync(csvDownload.absPath, 'utf8');
    assert.ok(csvText.length > 10);
    assert.ok(csvText.includes(','));
    assert.ok(!Object.hasOwn(csvReport, 'storage_name'), 'storage_name must not leak in API response');

    const xlsxReport = await analytics.generateReport(
      {
        organization: 1,
        report_type: 'task_completion',
        export_format: 'xlsx',
        title: 'Tasks XLSX Export',
      },
      admin.id
    );
    const xlsxDownload = analytics.getReportForDownload(xlsxReport.id, admin.id);
    const xlsxBuf = fs.readFileSync(xlsxDownload.absPath);
    assert.ok(xlsxBuf.length > 100);
    assert.equal(xlsxBuf[0], 0x50, 'XLSX must start with ZIP signature P');
    assert.equal(xlsxBuf[1], 0x4b, 'XLSX must start with ZIP signature K');

    const pdfReport = await analytics.generateReport(
      {
        organization: 1,
        report_type: 'team_performance',
        export_format: 'pdf',
        title: 'Teams PDF Export',
      },
      admin.id
    );
    const pdfDownload = analytics.getReportForDownload(pdfReport.id, admin.id);
    const pdfBuf = fs.readFileSync(pdfDownload.absPath);
    assert.ok(pdfBuf.length > 200);
    assert.equal(pdfBuf.subarray(0, 5).toString('ascii'), '%PDF-');

    const preview = analytics.getReport(pdfReport.id, admin.id);
    assert.ok(preview.preview && Array.isArray(preview.preview.columns));
    assert.ok(Array.isArray(preview.preview.rows));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Kanban board scales naturally for 5, 20, and 50 tasks without internal vertical scroll traps', () => {
  const { dir, orgs, projects, tasks } = createTempAnalyticsEnv();
  try {
    const admin = orgs.getRawMembersByOrganization(1)[0];
    const project = projects.getRawProjectsByOrganization(1)[0];
    const existingTodo = tasks
      .getKanbanBoard({ organization: 1, project: project.id })
      .columns.find((c) => c.status === 'todo').count;

    let added = 0;
    for (const targetCount of [5, 20, 50]) {
      while (existingTodo + added < targetCount) {
        added += 1;
        tasks.createTask(
          {
            organization: 1,
            project: project.id,
            title: `Natural Height Kanban Task ${added}`,
            status: 'todo',
            priority: 'medium',
          },
          admin.id
        );
      }
      const board = tasks.getKanbanBoard({ organization: 1, project: project.id });
      const todoCol = board.columns.find((c) => c.status === 'todo');
      assert.equal(todoCol.count, targetCount);
      assert.equal(todoCol.tasks.length, targetCount);
    }

    const css = fs.readFileSync(path.resolve('src/index.css'), 'utf8');
    const boardJsx = fs.readFileSync(path.resolve('src/components/tasks/KanbanBoard.jsx'), 'utf8');
    const colJsx = fs.readFileSync(path.resolve('src/components/tasks/KanbanColumn.jsx'), 'utf8');

    const kanbanCssBlock = css.slice(css.indexOf('.kanban-board'));
    assert.ok(kanbanCssBlock.includes('overflow-x: auto'), 'Kanban board must support horizontal scrolling');
    assert.ok(kanbanCssBlock.includes('overflow-y: auto'), 'Kanban task list must scroll vertically independently');
    assert.ok(css.includes('.kanban-no-scrollbar'), 'Kanban scrollbars must be hidden cross-browser');
    assert.ok(boardJsx.includes('kanban-no-scrollbar'), 'KanbanBoard must hide horizontal scrollbar');
    assert.ok(colJsx.includes('kanban-no-scrollbar'), 'KanbanColumn must hide vertical column scrollbar');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
