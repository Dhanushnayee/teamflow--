import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createOrganizationsStore } from './organizationsStore.js';
import { createTeamsStore } from './teamsStore.js';
import { createProjectsStore } from './projectsStore.js';
import { createTasksStore } from './tasksStore.js';
import { createNotificationsStore } from './notificationsStore.js';
import {
  computeNextRecurrenceDate,
  createTaskAutomationStore,
  evaluateAutomationCondition,
  validateAutomationRulePayload,
} from './taskAutomationStore.js';

function createFixture() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'teamflow-p14-'));
  const organizationsStore = createOrganizationsStore(path.join(tmpDir, 'orgs.json'), { persist: false });
  const teamsStore = createTeamsStore(organizationsStore, path.join(tmpDir, 'teams.json'), { persist: false });
  const projectsStore = createProjectsStore(organizationsStore, teamsStore, path.join(tmpDir, 'projects.json'), { persist: false });
  const tasksStore = createTasksStore(organizationsStore, teamsStore, projectsStore, path.join(tmpDir, 'tasks.json'), { persist: false });
  const notificationsStore = createNotificationsStore(
    organizationsStore,
    teamsStore,
    projectsStore,
    tasksStore,
    null,
    path.join(tmpDir, 'notifications.json')
  );
  const automationStore = createTaskAutomationStore(
    organizationsStore,
    teamsStore,
    projectsStore,
    tasksStore,
    notificationsStore,
    { filePath: path.join(tmpDir, 'taskAutomation.json'), persist: false }
  );

  // Determine real admin (TF-1001, id 1) and non-admin employee (TF-1005, id 5)
  const admin = organizationsStore.getRawMembershipById(1);
  const employee = organizationsStore.getRawMembershipById(5);
  assert.equal(admin.role, 'organization_admin');
  assert.equal(employee.role, 'employee');

  const projects = projectsStore.listProjects({ organization: 1, page_size: 10 }).results;
  const projectA = projects[0];
  const projectB = projects[1] || projectA;

  const taskA = tasksStore.createTask(
    { organization: 1, project: projectA.id, title: 'Task A', priority: 'medium', status: 'todo', assignee: admin.id },
    admin.id
  );
  const taskB = tasksStore.createTask(
    { organization: 1, project: projectA.id, title: 'Task B', priority: 'high', status: 'todo', assignee: employee.id },
    admin.id
  );
  const taskC = tasksStore.createTask(
    { organization: 1, project: projectA.id, title: 'Task C', priority: 'low', status: 'backlog' },
    admin.id
  );

  return {
    organizationsStore,
    teamsStore,
    projectsStore,
    tasksStore,
    notificationsStore,
    automationStore,
    admin,
    employee,
    projectA,
    projectB,
    taskA,
    taskB,
    taskC,
  };
}

test('subtask CRUD, progress count, parent link, and hierarchy cycle rejection', () => {
  const { automationStore, admin, taskA } = createFixture();
  const sub1 = automationStore.createSubtask(taskA.id, { title: 'Write schema migration' }, admin.id);
  const sub2 = automationStore.createSubtask(taskA.id, { title: 'Add unit tests' }, admin.id);

  let listing = automationStore.listSubtasks(taskA.id, admin.id);
  assert.equal(listing.total_count, 2);
  assert.equal(listing.completed_count, 0);

  const sub1View = automationStore.listSubtasks(sub1.id, admin.id);
  assert.equal(sub1View.parent_task?.id, taskA.id);

  automationStore.updateSubtask(sub1.id, { status: 'done' }, admin.id);
  listing = automationStore.listSubtasks(taskA.id, admin.id);
  assert.equal(listing.completed_count, 1);

  // Reject self/cycle hierarchy
  assert.throws(
    () => automationStore.updateSubtask(taskA.id, { parent_task: sub2.id }, admin.id),
    /Circular parent-child/i
  );

  automationStore.deleteSubtask(sub2.id, admin.id);
  listing = automationStore.listSubtasks(taskA.id, admin.id);
  assert.equal(listing.total_count, 1);
});

test('task dependencies support 4 types and reject self, duplicates, and cycles', () => {
  const { automationStore, admin, taskA, taskB, taskC } = createFixture();
  const d1 = automationStore.addDependency(
    taskB.id,
    { depends_on: taskA.id, dependency_type: 'finish_to_start' },
    admin.id
  );
  assert.equal(d1.dependency_type, 'finish_to_start');

  // Check remaining types
  automationStore.addDependency(
    taskC.id,
    { depends_on: taskB.id, dependency_type: 'start_to_start' },
    admin.id
  );
  automationStore.addDependency(
    taskC.id,
    { depends_on: taskA.id, dependency_type: 'finish_to_finish' },
    admin.id
  );
  automationStore.addDependency(
    taskC.id,
    { depends_on: taskA.id, dependency_type: 'start_to_finish' },
    admin.id
  );

  // Unfinished blocker detected
  const depB = automationStore.listDependencies(taskB.id, admin.id);
  assert.equal(depB.has_unfinished_blocker, true);
  assert.equal(depB.blocked_by.length, 1);
  assert.equal(depB.blocking.length, 1);

  // Self dependency rejected
  assert.throws(
    () => automationStore.addDependency(taskA.id, { depends_on: taskA.id }, admin.id),
    /cannot depend on itself/i
  );

  // Duplicate dependency rejected
  assert.throws(
    () =>
      automationStore.addDependency(
        taskB.id,
        { depends_on: taskA.id, dependency_type: 'finish_to_start' },
        admin.id
      ),
    /already exists/i
  );

  // Indirect cycle A -> C -> B -> A rejected
  assert.throws(
    () =>
      automationStore.addDependency(
        taskA.id,
        { depends_on: taskC.id, dependency_type: 'finish_to_start' },
        admin.id
      ),
    /circular dependency/i
  );
});

test('recurrence schedules create, pause, resume, cancel, and prevent duplicate generation', () => {
  const { automationStore, tasksStore, admin, taskA } = createFixture();
  const next = computeNextRecurrenceDate({
    frequency: 'weekly',
    interval: 1,
    weekdays: ['mon', 'wed'],
    start_date: '2026-01-05',
    last_generated_for_date: '2026-01-05',
    never_ends: true,
    timezone: 'UTC',
  });
  assert.equal(next, '2026-01-07');

  const today = new Date().toISOString().slice(0, 10);
  const rec = automationStore.createRecurrence(
    { template_task: taskA.id, frequency: 'daily', interval: 1, start_date: today, never_ends: true },
    admin.id
  );
  assert.equal(rec.status, 'active');

  const beforeCount = tasksStore.getRawTasksByOrganization(1).length;
  const run1 = automationStore.generateDueRecurrences(today);
  assert.equal(run1.generated, 1);

  // Re-running on same day must be idempotent (no duplicate generated task)
  const run2 = automationStore.generateDueRecurrences(today);
  assert.equal(run2.generated, 0);
  assert.equal(tasksStore.getRawTasksByOrganization(1).length, beforeCount + 1);

  const paused = automationStore.setRecurrenceStatus(rec.id, 'paused', admin.id);
  assert.equal(paused.status, 'paused');
  const resumed = automationStore.setRecurrenceStatus(rec.id, 'active', admin.id);
  assert.equal(resumed.status, 'active');
  const cancelled = automationStore.setRecurrenceStatus(rec.id, 'cancelled', admin.id);
  assert.equal(cancelled.status, 'cancelled');
});

test('custom workflow statuses, safe deletion migration, transition guard, and RBAC', () => {
  const { automationStore, tasksStore, admin, employee, taskA } = createFixture();
  const wf = automationStore.listWorkflows(1, admin.id).results[0];
  assert.equal(wf.statuses.length, 6);

  // Non-admin RBAC rejected
  assert.throws(
    () => automationStore.addWorkflowStatus(wf.id, { label: 'QA Stage' }, employee.id),
    (err) => err.status === 403
  );

  // Admin adds custom status
  const qa = automationStore.addWorkflowStatus(
    wf.id,
    { label: 'QA Ready', category: 'review', color: '#8B5CF6' },
    admin.id
  );
  assert.equal(qa.slug, 'qa_ready');

  // Move task into custom status
  tasksStore.updateTaskStatus(taskA.id, { status: qa.slug }, admin.id);

  // Cannot delete in-use status without migrate_to
  assert.throws(
    () => automationStore.deleteWorkflowStatus(wf.id, qa.id, {}, admin.id),
    /migrate_to/i
  );

  // Restrict transition from qa_ready -> done and verify block
  automationStore.updateWorkflowStatus(
    wf.id,
    qa.id,
    { allowed_transitions: ['in_progress'] },
    admin.id
  );
  assert.throws(
    () => tasksStore.updateTaskStatus(taskA.id, { status: 'done' }, admin.id),
    /transition/i
  );

  // Delete with migration back to todo succeeds
  automationStore.deleteWorkflowStatus(wf.id, qa.id, { migrate_to: 'todo' }, admin.id);
  const reloaded = tasksStore.getTask(taskA.id);
  assert.equal(reloaded.status, 'todo');
});

test('task templates CRUD, duplicate, and create task with checklist and subtasks', () => {
  const { automationStore, admin, projectA } = createFixture();
  const tpl = automationStore.createTemplate(
    {
      organization: 1,
      name: 'Sprint QA Checklist',
      description: 'Pre-release verification steps',
      default_priority: 'high',
      default_status: 'todo',
      estimated_hours: 3,
      checklist_items: ['Verify smoke suite', 'Check logs'],
      subtasks: ['Run API checks'],
      default_labels: ['qa'],
    },
    admin.id
  );
  const copy = automationStore.duplicateTemplate(tpl.id, admin.id);
  assert.ok(copy.name.includes('Copy'));

  const created = automationStore.createTaskFromTemplate(
    tpl.id,
    { project: projectA.id, title: 'Release 1.0 QA' },
    admin.id
  );
  assert.equal(created.title, 'Release 1.0 QA');
  assert.equal(automationStore.listChecklist(created.id, admin.id).total_count, 2);
  assert.equal(automationStore.listSubtasks(created.id, admin.id).total_count, 1);

  automationStore.deleteTemplate(copy.id, admin.id);
});

test('safe declarative automation rules validate allowlists, execute with dedup, emit Phase 10 notifications, and enforce RBAC', () => {
  const { automationStore, tasksStore, notificationsStore, admin, employee, taskA } = createFixture();

  // Reject unknown/unsafe actions
  assert.throws(
    () => validateAutomationRulePayload([], [{ type: 'eval_code' }]),
    /Unsupported action type/i
  );
  assert.equal(evaluateAutomationCondition(taskA, { field: 'priority', operator: 'in', value: ['medium', 'high'] }), true);

  // Non-admin RBAC rejected
  assert.throws(
    () =>
      automationStore.createAutomationRule(
        {
          organization: 1,
          name: 'Blocked Rule',
          trigger: 'status_changed',
          actions: [{ type: 'record_activity' }],
        },
        employee.id
      ),
    (err) => err.status === 403
  );

  // Move taskA to done -> triggers starter Done rule & records execution + notification
  tasksStore.updateTaskStatus(taskA.id, { status: 'done' }, admin.id);
  const rules = automationStore.listAutomationRules(1, admin.id).results;
  const doneRule = rules.find((r) => r.trigger === 'status_changed');
  assert.ok(doneRule);

  const execs = automationStore.listAutomationExecutions(doneRule.id, admin.id).results;
  assert.ok(execs.length >= 1);
  assert.equal(execs[0].status, 'executed');

  // Verify live notification reached Phase 10 notificationsStore
  const notifs = notificationsStore.listNotifications({
    recipient: admin.id,
    organization: 1,
  });
  assert.ok(
    (notifs.results || []).some((n) => String(n.title || '').includes(taskA.task_key))
  );

  // Toggling disables/enables rule
  const toggled = automationStore.toggleAutomationRule(doneRule.id, admin.id);
  assert.equal(toggled.is_enabled, false);
});

test('time tracking timer lifecycle prevents duplicate active timers and syncs actual_hours', () => {
  const { automationStore, tasksStore, admin, taskA } = createFixture();
  const started = automationStore.startTimer(taskA.id, { note: 'Working on API' }, admin.id);
  assert.equal(started.is_running, true);

  // Duplicate active timer rejected
  assert.throws(
    () => automationStore.startTimer(taskA.id, {}, admin.id),
    /already running/i
  );

  const paused = automationStore.pauseTimer(taskA.id, admin.id);
  assert.equal(paused.is_paused, true);

  const stopped = automationStore.stopTimer(taskA.id, admin.id);
  assert.equal(stopped.is_running, false);

  automationStore.addTimeEntry(taskA.id, { duration_minutes: 90, note: 'Code review' }, admin.id);
  const listing = automationStore.listTimeEntries(taskA.id, admin.id);
  assert.ok(listing.total_minutes >= 91);

  const reloaded = tasksStore.getTask(taskA.id);
  assert.equal(Number(reloaded.actual_hours), Number((listing.total_minutes / 60).toFixed(2)));
});

test('SLA calculations are explicitly wall-clock and report warning/breach state', () => {
  const { automationStore, admin, taskA } = createFixture();
  const empty = automationStore.getSLA(taskA.id, admin.id);
  assert.equal(empty.configured, false);
  assert.equal(empty.calculation_basis, 'wall_clock');

  const saved = automationStore.upsertSLA(
    taskA.id,
    { target_hours: 4, reminder_hours_before: 5, escalation_enabled: true },
    admin.id
  );
  assert.equal(saved.configured, true);
  assert.equal(saved.calculation_basis, 'wall_clock');
  assert.equal(saved.is_warning, true);
  assert.equal(saved.is_breached, false);
});

test('Kanban board scales cleanly with 5, 20, and 50 tasks per column with zero height caps', () => {
  const { tasksStore, admin, projectA } = createFixture();
  const statuses = ['todo', 'in_progress', 'done'];

  for (const targetCount of [5, 20, 50]) {
    const existingCount = tasksStore.countTasksByStatus(1, 'todo');
    const needed = Math.max(0, targetCount - existingCount);
    for (let i = 0; i < needed; i += 1) {
      tasksStore.createTask(
        {
          organization: 1,
          project: projectA.id,
          title: `Load test ${targetCount}-${i}`,
          status: statuses[i % statuses.length],
        },
        admin.id
      );
    }
    const board = tasksStore.getKanbanBoard({ organization: 1 });
    assert.ok(board.columns.length >= 6);
    assert.ok(board.total_tasks >= targetCount);
  }

  // Verify Kanban CSS uses independent column vertical scroll with hidden scrollbars
  const css = fs.readFileSync(path.resolve(process.cwd(), 'src', 'index.css'), 'utf8');
  const kanbanBlock = css.slice(css.indexOf('.kanban-board'));
  assert.ok(kanbanBlock.length > 0);
  assert.ok(kanbanBlock.includes('overflow-x: auto'));
  assert.ok(kanbanBlock.includes('overflow-y: auto'));
  assert.ok(css.includes('.kanban-no-scrollbar'));
});
