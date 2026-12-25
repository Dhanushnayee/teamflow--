import { memo, useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { useDroppable } from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Plus } from 'lucide-react';
import {
  KANBAN_COLUMN_ACCENT,
  TASK_STATUS_DOT,
} from '../../utils/taskHelpers.js';
import TaskCard from './TaskCard.jsx';

export const MAX_VISIBLE_KANBAN_TASKS = 15;
const TASK_LIST_BOTTOM_PADDING_PX = 12; // matches p-3

const SortableTaskItem = memo(function SortableTaskItem({ task, isSelected, onSelectTask }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: `task-${task.id}`,
    data: { type: 'task', task, status: task.status },
  });

  const style = useMemo(
    () => ({
      transform: CSS.Transform.toString(transform),
      transition,
      opacity: isDragging ? 0.3 : 1,
    }),
    [transform, transition, isDragging]
  );

  const handleClick = useCallback(() => {
    onSelectTask?.(task);
  }, [onSelectTask, task]);

  return (
    <TaskCard
      task={task}
      isSelected={isSelected}
      setNodeRef={setNodeRef}
      style={style}
      dragAttributes={attributes}
      dragListeners={listeners}
      onClick={handleClick}
    />
  );
});

function KanbanColumn({ column, selectedTaskId = null, onAddTask, onSelectTask }) {
  const { setNodeRef, isOver } = useDroppable({
    id: `column-${column.status}`,
    data: { type: 'column', status: column.status },
  });
  const listRef = useRef(null);
  const isScrollable = column.tasks.length > MAX_VISIBLE_KANBAN_TASKS;

  const setListRef = useCallback(
    (node) => {
      listRef.current = node;
      setNodeRef(node);
    },
    [setNodeRef]
  );

  // Grow naturally up to 15 tasks; above 15, cap strictly at the 15th card's bottom edge
  useLayoutEffect(() => {
    const listEl = listRef.current;
    if (!listEl) return undefined;

    if (!isScrollable) {
      if (listEl.style.maxHeight !== '') {
        listEl.style.maxHeight = '';
      }
      return undefined;
    }

    const measureMaxHeight = () => {
      const cards = listEl.querySelectorAll(':scope > [data-task-id]');
      const fifteenthCard = cards[MAX_VISIBLE_KANBAN_TASKS - 1];
      if (!fifteenthCard) return;
      const maxPx =
        fifteenthCard.offsetTop + fifteenthCard.offsetHeight + TASK_LIST_BOTTOM_PADDING_PX;
      const nextMaxHeight = `${Math.ceil(maxPx)}px`;
      if (listEl.style.maxHeight !== nextMaxHeight) {
        listEl.style.maxHeight = nextMaxHeight;
      }
    };

    measureMaxHeight();

    let cancelled = false;
    window.addEventListener('resize', measureMaxHeight);
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) measureMaxHeight();
      });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('resize', measureMaxHeight);
    };
  }, [isScrollable, column.tasks]);

  const accent = KANBAN_COLUMN_ACCENT[column.status] || 'border-t-slate-400';
  const statusDot = TASK_STATUS_DOT[column.status] || 'bg-slate-400';
  const taskIds = useMemo(
    () => column.tasks.map((t) => `task-${t.id}`),
    [column.tasks]
  );
  const customBorderStyle = useMemo(
    () => (column.color ? { borderTopColor: column.color } : undefined),
    [column.color]
  );

  return (
    <section
      aria-label={`${column.label} column`}
      data-kanban-column={column.status}
      data-kanban-scrollable={isScrollable ? 'true' : 'false'}
      style={customBorderStyle}
      className={`kanban-column shrink-0 border-t-[3px] ${
        column.color ? '' : accent
      } ${isOver ? 'kanban-column--over' : ''}`}
    >
      <header className="kanban-column-header flex items-center justify-between gap-2 px-3.5 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${column.color ? '' : statusDot}`}
            style={column.color ? { backgroundColor: column.color } : undefined}
            aria-hidden="true"
          />
          <h3 className="truncate text-[13px] font-semibold tracking-tight text-slate-800">
            {column.label}
          </h3>
          <span className="inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-md bg-white px-1.5 text-[11px] font-semibold text-slate-600 tabular-nums border border-slate-200/90">
            {column.tasks.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onAddTask?.(column.status)}
          aria-label={`Add task to ${column.label}`}
          title={`Add task to ${column.label}`}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-white hover:text-blue-600 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </header>

      <div
        ref={setListRef}
        data-kanban-task-list={column.status}
        className={`kanban-task-list kanban-no-scrollbar p-3${
          isScrollable ? ' kanban-task-list--scrollable' : ''
        }`}
      >
        <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
          {column.tasks.length === 0 ? (
            <div className="flex min-h-[160px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300/80 bg-white/50 px-4 py-8 text-center">
              <p className="text-xs font-medium text-slate-500">No tasks here yet</p>
              <p className="mt-0.5 text-[11px] text-slate-400">Drag a task or add one below</p>
              <button
                type="button"
                onClick={() => onAddTask?.(column.status)}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-600 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add task
              </button>
            </div>
          ) : (
            column.tasks.map((task) => (
              <SortableTaskItem
                key={task.id}
                task={task}
                isSelected={selectedTaskId === task.id}
                onSelectTask={onSelectTask}
              />
            ))
          )}
        </SortableContext>
      </div>
    </section>
  );
}

export default memo(KanbanColumn);
