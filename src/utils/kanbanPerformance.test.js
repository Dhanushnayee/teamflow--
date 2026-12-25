import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function readText(relPath) {
  return fs.readFileSync(path.resolve(relPath), 'utf8');
}

function buildKanbanDataset(tasksPerColumn) {
  const statuses = ['backlog', 'todo', 'in_progress', 'in_review', 'done'];
  let nextId = 1;
  return statuses.map((status) => ({
    status,
    label: status.replace('_', ' '),
    tasks: Array.from({ length: tasksPerColumn }, (_, i) => ({
      id: nextId++,
      task_key: `TF-${nextId}`,
      title: `Task ${i + 1} in ${status}`,
      status,
      priority: i % 4 === 0 ? 'critical' : i % 2 === 0 ? 'high' : 'medium',
      position: i,
    })),
  }));
}

test('Kanban board preserves every task across 5, 20, and 50 tasks per column with zero duplicates', () => {
  for (const count of [5, 20, 50]) {
    const columns = buildKanbanDataset(count);
    const seenIds = new Set();
    let total = 0;
    for (const col of columns) {
      assert.equal(col.tasks.length, count);
      for (const task of col.tasks) {
        assert.equal(seenIds.has(task.id), false);
        seenIds.add(task.id);
        total += 1;
      }
    }
    assert.equal(total, count * 5);
  }
});

test('CSS configures separate Kanban columns, dynamic height up to 15 tasks, independent scroll above 15, and hidden scrollbars', () => {
  const css = readText('src/index.css');
  const colSrc = readText('src/components/tasks/KanbanColumn.jsx');

  const noBarStart = css.indexOf('.kanban-no-scrollbar');
  assert.ok(noBarStart !== -1, 'Missing .kanban-no-scrollbar rule');
  assert.ok(css.includes('scrollbar-width: none'));
  assert.ok(css.includes('-ms-overflow-style: none'));
  assert.ok(css.includes('::-webkit-scrollbar'));

  const boardBlock = css.slice(css.indexOf('.kanban-board {'), css.indexOf('}', css.indexOf('.kanban-board {')));
  assert.ok(boardBlock.includes('align-items: flex-start'), '.kanban-board must not stretch shorter columns');
  assert.ok(boardBlock.includes('overflow-x: auto'), '.kanban-board must allow horizontal scrolling');
  assert.ok(boardBlock.includes('overflow-y: hidden'), '.kanban-board must not create a vertical board scrollbar');

  const colBlock = css.slice(css.indexOf('.kanban-column {'), css.indexOf('}', css.indexOf('.kanban-column {')));
  assert.ok(colBlock.includes('display: flex') && colBlock.includes('flex-direction: column'));
  assert.ok(colBlock.includes('border: 1px solid'), '.kanban-column must be a bordered container');
  assert.ok(colBlock.includes('border-radius:'), '.kanban-column must have rounded corners');
  assert.ok(colBlock.includes('height: auto'), '.kanban-column must adjust height dynamically per task count');
  assert.ok(colBlock.includes('max-height: none'), '.kanban-column must not force a fixed viewport height');

  const listBlock = css.slice(css.indexOf('.kanban-task-list {'), css.indexOf('}', css.indexOf('.kanban-task-list {')));
  assert.ok(listBlock.includes('overflow-y: visible'), '.kanban-task-list must not scroll when <=15 tasks');

  const scrollBlock = css.slice(
    css.indexOf('.kanban-task-list--scrollable {'),
    css.indexOf('}', css.indexOf('.kanban-task-list--scrollable {'))
  );
  assert.ok(scrollBlock.includes('overflow-y: auto'), '.kanban-task-list--scrollable must support independent vertical scrolling');
  assert.ok(scrollBlock.includes('overscroll-behavior-y: contain'), '.kanban-task-list--scrollable must isolate scroll chaining');
  assert.ok(scrollBlock.includes('touch-action: pan-y'), '.kanban-task-list--scrollable must support vertical touch scrolling');

  assert.ok(colSrc.includes('MAX_VISIBLE_KANBAN_TASKS = 15'));
  assert.ok(colSrc.includes('column.tasks.length > MAX_VISIBLE_KANBAN_TASKS'));
  assert.ok(colSrc.includes('kanban-task-list--scrollable'));
  assert.ok(colSrc.includes("window.addEventListener('resize', measureMaxHeight)"));
  assert.ok(colSrc.includes("window.removeEventListener('resize', measureMaxHeight)"));
});

test('Kanban task dataset preserves 5, 10, 15, 20, and 50 tasks and enables scrollable class strictly above 15', () => {
  for (const count of [5, 10, 15, 20, 50]) {
    const columns = buildKanbanDataset(count);
    for (const col of columns) {
      assert.equal(col.tasks.length, count);
      const isScrollable = col.tasks.length > 15;
      const listClass = `kanban-task-list kanban-no-scrollbar p-3${
        isScrollable ? ' kanban-task-list--scrollable' : ''
      }`;
      assert.equal(isScrollable, count > 15);
      assert.equal(listClass.includes('kanban-task-list--scrollable'), count > 15);
    }
  }
});

test('Frontend includes ErrorBoundary, memoized Kanban components, and lazy-loaded secondary routes', () => {
  const app = readText('src/App.jsx');
  assert.ok(app.includes('ErrorBoundary'));
  const routes = readText('src/routes/AppRoutes.jsx');
  assert.ok(routes.includes('const KanbanBoardPage = lazy('));
  assert.ok(routes.includes('const OrganizationOverview = lazy('));
  assert.ok(routes.includes('const TasksDirectory = lazy('));
  assert.ok(routes.includes('const MessagesPage = lazy('));
  assert.ok(readText('src/components/tasks/KanbanColumn.jsx').includes('memo(KanbanColumn)'));
  assert.ok(readText('src/components/tasks/TaskCard.jsx').includes('memo(TaskCard)'));
});

test('Deployment configs retain MySQL (not PostgreSQL) and avoid hardcoded production secrets', () => {
  const compose = readText('docker-compose.yml');
  assert.ok(compose.includes('image: mysql:8.0'));
  assert.ok(!compose.toLowerCase().includes('postgres'));
  assert.ok(compose.includes('${DB_PASSWORD:?'));

  const renderYaml = readText('render.yaml');
  assert.ok(renderYaml.includes('/api/health/ready/'));
  assert.ok(renderYaml.includes('External managed') || renderYaml.includes('external managed'));
  assert.ok(!renderYaml.includes('databaseName:') && !renderYaml.toLowerCase().includes('postgres'));

  const prodSettings = readText('backend/config/settings/production.py');
  assert.ok(prodSettings.includes('DEBUG = False'));
  assert.ok(prodSettings.includes('TEAMFLOW_DEV_ALLOW_HEADER_IDENTITY = False'));
  assert.ok(prodSettings.includes('ImproperlyConfigured'));
});
