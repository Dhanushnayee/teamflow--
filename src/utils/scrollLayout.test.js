import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

function readText(relPath) {
  return fs.readFileSync(path.resolve(relPath), 'utf8');
}

function getCssBlock(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  assert.ok(match, `Missing CSS block for ${selector}`);
  return match[1];
}

test('Sidebar enforces independent vertical scrolling with min-h-0, sticky desktop shell, and 100dvh', () => {
  const sidebar = readText('src/components/sidebar/Sidebar.jsx');
  const sidebarItem = readText('src/components/sidebar/SidebarItem.jsx');
  const css = readText('src/index.css');

  // Aside uses viewport-clamped flex column without stale bottom-0 on desktop sticky
  assert.ok(sidebar.includes('sidebar-shell'), 'Sidebar aside must use .sidebar-shell');
  assert.ok(sidebar.includes('min-h-0 flex-col'), 'Sidebar aside must be min-h-0 flex-col');
  assert.ok(sidebar.includes('lg:sticky lg:top-0 lg:bottom-auto'), 'Desktop sidebar must clear bottom-0 on sticky');

  // Nav region shrinks independently and scrolls vertically with no horizontal bar
  assert.ok(
    sidebar.includes('sidebar-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden'),
    'Sidebar nav must include min-h-0 flex-1 overflow-y-auto overflow-x-hidden'
  );
  assert.ok(sidebar.includes('pb-6'), 'Sidebar nav must reserve bottom padding for final item clearance');
  assert.ok(sidebar.includes('mt-auto shrink-0'), 'Sidebar profile footer must stay pinned at bottom');

  // Long labels shrink cleanly inside flex row
  assert.ok(sidebarItem.includes('min-w-0 truncate whitespace-nowrap'));

  const shellBlock = getCssBlock(css, '.sidebar-shell');
  assert.ok(shellBlock.includes('height: 100vh'));
  assert.ok(shellBlock.includes('height: 100dvh'));
  assert.ok(shellBlock.includes('max-height: 100dvh'));

  const scrollBlock = getCssBlock(css, '.sidebar-scroll');
  assert.ok(scrollBlock.includes('min-height: 0'));
  assert.ok(scrollBlock.includes('overscroll-behavior-y: contain'));
  assert.ok(scrollBlock.includes('touch-action: pan-y'));
});

test('Kanban board hides all scrollbars, isolates column vertical scrolling, supports Shift+Wheel, and styles cards for light/dark themes', () => {
  const css = readText('src/index.css');
  const kanbanBoard = readText('src/components/tasks/KanbanBoard.jsx');
  const kanbanColumn = readText('src/components/tasks/KanbanColumn.jsx');
  const taskCard = readText('src/components/tasks/TaskCard.jsx');
  const layout = readText('src/components/layout/AppLayout.jsx');

  // Cross-browser scrollbar hiding applied to BOTH board and column task lists
  const noBarBlock = getCssBlock(css, '.kanban-no-scrollbar');
  assert.ok(noBarBlock.includes('scrollbar-width: none'));
  assert.ok(noBarBlock.includes('-ms-overflow-style: none'));
  assert.ok(css.includes('.kanban-no-scrollbar::-webkit-scrollbar'));
  assert.ok(!css.includes('kanban-sticky-scrollbar'), 'Visible sticky scrollbar track must be removed');

  assert.ok(kanbanBoard.includes('kanban-board kanban-no-scrollbar'));
  assert.ok(kanbanColumn.includes('kanban-task-list kanban-no-scrollbar'));
  assert.ok(kanbanColumn.includes('kanban-column-header'));

  // Shift + Mouse Wheel horizontal scrolling with proper cleanup
  assert.ok(kanbanBoard.includes('event.shiftKey'));
  assert.ok(kanbanBoard.includes("addEventListener('wheel'"));
  assert.ok(kanbanBoard.includes("removeEventListener('wheel'"));
  assert.ok(kanbanBoard.includes('selectedTaskId={selectedTaskId}'));

  // Separate column containers + non-stretching board + pinned header + dynamic 15-task scroll list
  const boardBlock = getCssBlock(css, '.kanban-board');
  assert.ok(boardBlock.includes('align-items: flex-start'));

  const colBlock = getCssBlock(css, '.kanban-column');
  assert.ok(colBlock.includes('flex: 0 0 308px'));
  assert.ok(colBlock.includes('height: auto'));
  assert.ok(colBlock.includes('background-color:'));
  assert.ok(colBlock.includes('border: 1px solid'));

  const headerBlock = getCssBlock(css, '.kanban-column-header');
  assert.ok(headerBlock.includes('flex-shrink: 0'));

  const listBlock = getCssBlock(css, '.kanban-task-list');
  assert.ok(listBlock.includes('overflow-y: visible'));
  assert.ok(listBlock.includes('overflow-x: clip'));
  const scrollableListBlock = getCssBlock(css, '.kanban-task-list--scrollable');
  assert.ok(scrollableListBlock.includes('overflow-y: auto'));
  assert.ok(scrollableListBlock.includes('overflow-x: hidden'));
  assert.ok(scrollableListBlock.includes('overscroll-behavior-y: contain'));
  assert.ok(scrollableListBlock.includes('touch-action: pan-y'));
  assert.ok(kanbanColumn.includes('MAX_VISIBLE_KANBAN_TASKS = 15'));
  assert.ok(kanbanColumn.includes('data-kanban-scrollable'));
  assert.ok(kanbanColumn.includes('document.fonts?.ready'));

  // TaskCard includes priority badges, selected/overdue/dragging states, and light/dark CSS
  assert.ok(taskCard.includes('kanban-task-card--selected'));
  assert.ok(taskCard.includes('kanban-task-card--overdue'));
  assert.ok(taskCard.includes('kanban-task-card--dragging'));
  assert.ok(taskCard.includes('kanban-priority-low'));
  assert.ok(css.includes("html[data-theme='dark'] .kanban-column"));
  assert.ok(css.includes("html[data-theme='dark'] .kanban-task-card"));

  // Sidebar scrolling & page horizontal clipping remain intact
  assert.ok(layout.includes('app-shell-fixed'));
  const htmlBlock = getCssBlock(css, 'html');
  const bodyBlock = getCssBlock(css, 'body');
  assert.ok(htmlBlock.includes('overflow-x: clip'));
  assert.ok(bodyBlock.includes('overflow-x: clip'));
});
