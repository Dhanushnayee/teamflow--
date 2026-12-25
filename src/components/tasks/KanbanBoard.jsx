import { useEffect, useMemo, useRef, useState } from 'react';
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import KanbanColumn from './KanbanColumn.jsx';
import TaskCard from './TaskCard.jsx';

function findTaskLocation(columns, sortableId) {
  const idStr = String(sortableId);
  if (!idStr.startsWith('task-')) return null;
  const taskId = Number(idStr.slice(5));
  for (let colIdx = 0; colIdx < columns.length; colIdx += 1) {
    const taskIdx = columns[colIdx].tasks.findIndex((t) => t.id === taskId);
    if (taskIdx !== -1) {
      return {
        colIdx,
        taskIdx,
        status: columns[colIdx].status,
        task: columns[colIdx].tasks[taskIdx],
      };
    }
  }
  return null;
}

function findTargetStatus(columns, overId) {
  const idStr = String(overId || '');
  if (idStr.startsWith('column-')) {
    return idStr.slice(7);
  }
  const loc = findTaskLocation(columns, overId);
  return loc ? loc.status : null;
}

export default function KanbanBoard({
  columns = [],
  selectedTaskId = null,
  onMoveTask,
  onAddTask,
  onSelectTask,
}) {
  const [activeTask, setActiveTask] = useState(null);
  const inFlightRef = useRef(new Set());
  const dragOriginRef = useRef(null);
  const boardRef = useRef(null);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Enable Shift + Mouse Wheel horizontal scrolling without hijacking vertical column scrolling
  useEffect(() => {
    const boardEl = boardRef.current;
    if (!boardEl) return undefined;

    const handleWheel = (event) => {
      if (!event.shiftKey) return;
      if (Math.abs(event.deltaY) === 0 || Math.abs(event.deltaX) > 0) return;
      if (boardEl.scrollWidth <= boardEl.clientWidth + 1) return;
      event.preventDefault();
      boardEl.scrollLeft += event.deltaY;
    };

    boardEl.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      boardEl.removeEventListener('wheel', handleWheel);
    };
  }, []);

  const activeTaskId = activeTask?.id ?? null;
  const taskMap = useMemo(() => {
    const map = new Map();
    for (const col of columns) {
      for (const task of col.tasks) map.set(task.id, task);
    }
    return map;
  }, [columns]);

  function handleDragStart(event) {
    const loc = findTaskLocation(columns, event.active.id);
    if (!loc) return;
    setActiveTask(loc.task);
    dragOriginRef.current = { status: loc.status, index: loc.taskIdx };
  }

  function handleDragCancel() {
    setActiveTask(null);
    dragOriginRef.current = null;
  }

  async function handleDragEnd(event) {
    const { active, over } = event;
    const origin = dragOriginRef.current;
    setActiveTask(null);
    dragOriginRef.current = null;

    if (!over || !origin) return;

    const sourceLoc = findTaskLocation(columns, active.id);
    if (!sourceLoc) return;

    const targetStatus = findTargetStatus(columns, over.id);
    if (!targetStatus) return;

    const targetColIdx = columns.findIndex((c) => c.status === targetStatus);
    if (targetColIdx === -1) return;

    const targetCol = columns[targetColIdx];
    const overIsColumn = String(over.id).startsWith('column-');
    const overTaskLoc = overIsColumn ? null : findTaskLocation(columns, over.id);

    let nextColumns;
    let newPosition;

    if (sourceLoc.status === targetStatus) {
      if (overIsColumn) {
        newPosition = targetCol.tasks.length - 1;
      } else if (overTaskLoc) {
        newPosition = overTaskLoc.taskIdx;
      } else {
        return;
      }
      if (newPosition === sourceLoc.taskIdx) return;

      const reordered = arrayMove(targetCol.tasks, sourceLoc.taskIdx, newPosition);
      nextColumns = columns.map((col, idx) =>
        idx === targetColIdx ? { ...col, tasks: reordered } : col
      );
    } else {
      const movedTask = { ...sourceLoc.task, status: targetStatus };
      const sourceTasks = columns[sourceLoc.colIdx].tasks.filter(
        (t) => t.id !== sourceLoc.task.id
      );
      const destTasks = [...targetCol.tasks];
      newPosition = overTaskLoc ? overTaskLoc.taskIdx : destTasks.length;
      destTasks.splice(newPosition, 0, movedTask);

      nextColumns = columns.map((col, idx) => {
        if (idx === sourceLoc.colIdx) return { ...col, tasks: sourceTasks };
        if (idx === targetColIdx) return { ...col, tasks: destTasks };
        return col;
      });
    }

    // Prevent duplicate concurrent API status updates for the same task
    if (inFlightRef.current.has(sourceLoc.task.id)) return;
    inFlightRef.current.add(sourceLoc.task.id);

    try {
      await onMoveTask?.({
        task: sourceLoc.task,
        nextStatus: targetStatus,
        nextPosition: newPosition,
        optimisticColumns: nextColumns,
        previousColumns: columns,
      });
    } finally {
      inFlightRef.current.delete(sourceLoc.task.id);
    }
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragCancel={handleDragCancel}
      onDragEnd={handleDragEnd}
    >
      <div
        ref={boardRef}
        data-testid="kanban-board-scroll"
        className="kanban-board kanban-no-scrollbar w-full"
        aria-label="Kanban board scroll container"
      >
        {columns.map((column) => (
          <KanbanColumn
            key={column.status}
            column={column}
            selectedTaskId={selectedTaskId}
            onAddTask={onAddTask}
            onSelectTask={onSelectTask}
          />
        ))}
      </div>

      <DragOverlay dropAnimation={{ duration: 160, easing: 'ease-out' }}>
        {activeTaskId && taskMap.has(activeTaskId) ? (
          <div className="w-[280px] rotate-1">
            <TaskCard task={taskMap.get(activeTaskId)} isDragging />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
