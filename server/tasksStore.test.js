import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ApiError,
  assertPermission,
  createOrganizationsStore,
} from './organizationsStore.js';
import { createTeamsStore } from './teamsStore.js';
import { createProjectsStore } from './projectsStore.js';
import { createTasksStore } from './tasksStore.js';

function createFixture() {
  const orgStore = createOrganizationsStore('', { persist: false });
  const teamStore = createTeamsStore(orgStore, '', { persist: false });
  const projectStore = createProjectsStore(orgStore, teamStore, '', { persist: false });
  const taskStore = createTasksStore(orgStore, teamStore, projectStore, '', { persist: false });
  return { orgStore, teamStore, projectStore, taskStore };
}

test('tasks store seeds 14 tasks and wires live progress into projects and workload into teams', () => {
  const { teamStore, projectStore, taskStore } = createFixture();
  const list = taskStore.listTasks({ organization: 1, pageSize: 50 });
  assert.equal(list.count, 14);

  const progress = projectStore.getProgress(1);
  assert.equal(progress.task_module_ready, true);
  assert.equal(progress.total_tasks, 5);
  assert.equal(progress.completed_tasks, 1);
  assert.equal(progress.progress_percent, 20);

  const workload = teamStore.getWorkload(1);
  assert.equal(workload.task_module_ready, true);
  assert.ok(workload.summary.assigned_tasks > 0);
});

test('task creation, cross-org checks, date validation, and status reordering work cleanly', () => {
  const { orgStore, taskStore } = createFixture();
  const orgB = orgStore.createOrganization({ name: 'Other Org', email: 'ops@other.local' });
  const empB = orgStore.createEmployee(orgB.id, {
    employee_id: 'OT-01',
    full_name: 'External Dev',
    email: 'dev@other.local',
    job_title: 'Dev',
    department: 'Engineering',
    role: 'employee',
    joined_at: '2026-01-10',
    status: 'active',
  });

  // Cross-org assignee rejected
  assert.throws(
    () =>
      taskStore.createTask({
        organization: 1,
        project: 1,
        assignee: empB.id,
        title: 'Invalid Task',
      }),
    (err) => err instanceof ApiError && err.status === 400 && Boolean(err.fields?.assignee)
  );

  // Invalid date range rejected
  assert.throws(
    () =>
      taskStore.createTask({
        organization: 1,
        project: 1,
        title: 'Bad Dates',
        start_date: '2027-02-10',
        due_date: '2027-02-01',
      }),
    (err) => err instanceof ApiError && err.status === 400 && Boolean(err.fields?.due_date)
  );

  const created = taskStore.createTask(
    {
      organization: 1,
      project: 1,
      title: 'Implement circuit breaker',
      priority: 'high',
      status: 'todo',
      tag_names: ['Backend', 'Resilience'],
    },
    1
  );
  assert.ok(created.task_key.startsWith('TEAM-001-'));
  assert.equal(created.tags.length, 2);

  const moved = taskStore.updateTaskStatus(created.id, { status: 'in_progress', position: 0 }, 1);
  assert.equal(moved.status, 'in_progress');
  assert.equal(moved.position, 0);

  const acts = taskStore.listActivities(created.id);
  assert.ok(acts.count >= 2);
});

test('comment author permissions and attachment validation are enforced', () => {
  const { taskStore } = createFixture();
  const comment = taskStore.addComment(1, { content: 'Initial note', author: 2 });

  // Non-admin non-author cannot edit or delete
  assert.throws(
    () => taskStore.updateComment(1, comment.id, { content: 'Hack' }, { actorId: 3, role: 'employee' }),
    (err) => err instanceof ApiError && err.status === 403
  );
  assert.throws(
    () => taskStore.deleteComment(1, comment.id, { actorId: 3, role: 'employee' }),
    (err) => err instanceof ApiError && err.status === 403
  );

  // Author can edit and delete
  const edited = taskStore.updateComment(1, comment.id, { content: 'Updated note' }, { actorId: 2, role: 'employee' });
  assert.equal(edited.content, 'Updated note');
  taskStore.deleteComment(1, comment.id, { actorId: 2, role: 'employee' });

  // Executable extension rejected
  assert.throws(
    () =>
      taskStore.addAttachment(1, {
        filename: 'payload.exe',
        content_base64: Buffer.from('test').toString('base64'),
      }),
    (err) => err instanceof ApiError && err.status === 400
  );

  // Valid txt accepted
  const att = taskStore.addAttachment(1, {
    filename: 'notes.txt',
    content_base64: Buffer.from('hello world').toString('base64'),
    mime_type: 'text/plain',
  }, 1);
  assert.equal(att.original_filename, 'notes.txt');
  assert.equal(att.download_url, `/api/tasks/1/attachments/${att.id}/download/`);
  assert.equal(att.storage_name, undefined);
});

test('My Tasks tabs, Kanban grouping, search, and RBAC delete permissions work', () => {
  const { taskStore } = createFixture();
  const allMine = taskStore.getMyTasks({ organization: 1, assignee: 1, tab: 'all' });
  assert.ok(allMine.count >= 2);

  const doneMine = taskStore.getMyTasks({ organization: 1, assignee: 1, tab: 'completed' });
  assert.ok(doneMine.results.every((t) => t.status === 'done'));

  const board = taskStore.getKanbanBoard({ organization: 1 });
  assert.equal(board.columns.length, 6);
  assert.equal(board.total_tasks, 14);

  assert.throws(
    () => assertPermission('employee', 'task.delete'),
    (err) => err instanceof ApiError && err.status === 403
  );
  assert.doesNotThrow(() => assertPermission('organization_admin', 'task.delete'));
});
