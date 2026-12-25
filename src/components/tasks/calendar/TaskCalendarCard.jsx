import { Calendar, Flag, FolderKanban, GripVertical } from 'lucide-react';
import {
  TASK_PRIORITY_DOT,
  TASK_STATUS_DOT,
  TASK_STATUS_OPTIONS,
} from '../../../utils/taskHelpers.js';
import {
  formatShortDueDate,
  getAssigneeInitials,
  getCalendarPriorityAccentClass,
  getCalendarStatusBadgeClass,
  isTaskOverdueLocal,
} from '../../../utils/taskCalendarHelpers.js';

export default function TaskCalendarCard({
  task,
  variant = 'compact',
  isSelected = false,
  onSelect,
  onStatusChange,
  onDragStart,
  onDragEnd,
}) {
  const overdue = isTaskOverdueLocal(task);
  const canDrag = Boolean(task.can_reschedule);
  const assigneeName = task.assignee_details?.full_name || 'Unassigned';
  const projectName = task.project_details?.name || 'No project';
  const statusLabel =
    task.status_label ||
    TASK_STATUS_OPTIONS.find((s) => s.value === task.status)?.label ||
    task.status;
  const priorityLabel = task.priority_label || task.priority;

  const statusBadgeClass = getCalendarStatusBadgeClass(task.status);
  const priorityBadgeClass = getCalendarPriorityAccentClass(task.priority);

  const handleDragStart = (e) => {
    if (!canDrag) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(task.id));
    onDragStart?.(task);
  };

  if (variant === 'compact') {
    return (
      <div
        role="button"
        tabIndex={0}
        draggable={canDrag}
        onDragStart={handleDragStart}
        onDragEnd={() => onDragEnd?.()}
        onClick={(e) => {
          e.stopPropagation();
          onSelect?.(task);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            onSelect?.(task);
          }
        }}
        aria-label={`${task.task_key}: ${task.title}, ${priorityLabel} priority, ${statusLabel}`}
        aria-pressed={isSelected}
        className={`tcal-task-card group w-full rounded-lg border px-2 py-1.5 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
          overdue ? 'tcal-task-card--overdue' : ''
        } ${isSelected ? 'tcal-task-card--selected' : ''}`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1">
            {canDrag && (
              <GripVertical
                className="h-3 w-3 shrink-0 text-slate-300 opacity-0 transition-opacity group-hover:opacity-100"
                aria-hidden="true"
              />
            )}
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                TASK_PRIORITY_DOT[task.priority] || 'bg-slate-400'
              }`}
              title={`Priority: ${priorityLabel}`}
              aria-hidden="true"
            />
            <span className="truncate text-[10px] font-mono font-medium text-slate-500">
              {task.task_key}
            </span>
          </div>
          <span
            className={`shrink-0 rounded px-1 py-px text-[9px] font-semibold uppercase tracking-wide border ${priorityBadgeClass}`}
          >
            {priorityLabel}
          </span>
        </div>

        <p className="mt-0.5 line-clamp-2 text-[11.5px] font-medium leading-snug text-slate-800">
          {task.title}
        </p>

        <div className="mt-1 flex items-center justify-between gap-1.5 text-[10px]">
          <span
            className={`inline-flex max-w-[58%] items-center gap-1 truncate rounded px-1.5 py-px font-medium border ${statusBadgeClass}`}
          >
            <span
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                TASK_STATUS_DOT[task.status] || 'bg-slate-400'
              }`}
              aria-hidden="true"
            />
            <span className="truncate">{statusLabel}</span>
          </span>
          <span
            className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-200/80 text-[8.5px] font-semibold text-slate-700"
            title={`Assignee: ${assigneeName}`}
          >
            {getAssigneeInitials(assigneeName)}
          </span>
        </div>

        <div className="mt-1 flex items-center justify-between gap-1 text-[9.5px] text-slate-500">
          <span className="truncate" title={projectName}>
            {projectName}
          </span>
          <span
            className={`shrink-0 tabular-nums ${
              overdue ? 'font-semibold text-rose-600' : ''
            }`}
          >
            {overdue ? 'Overdue' : formatShortDueDate(task.due_date)}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      draggable={canDrag}
      onDragStart={handleDragStart}
      onDragEnd={() => onDragEnd?.()}
      onClick={(e) => {
        e.stopPropagation();
        onSelect?.(task);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          onSelect?.(task);
        }
      }}
      aria-label={`${task.task_key}: ${task.title}`}
      aria-pressed={isSelected}
      className={`tcal-task-card group w-full rounded-xl border p-3.5 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
        overdue ? 'tcal-task-card--overdue' : ''
      } ${isSelected ? 'tcal-task-card--selected' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {canDrag && (
            <GripVertical
              className="h-3.5 w-3.5 shrink-0 text-slate-400"
              aria-hidden="true"
            />
          )}
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-mono font-semibold text-slate-600">
            {task.task_key}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${priorityBadgeClass}`}
          >
            <Flag className="h-3 w-3" aria-hidden="true" />
            {priorityLabel}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${statusBadgeClass}`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                TASK_STATUS_DOT[task.status] || 'bg-slate-400'
              }`}
              aria-hidden="true"
            />
            {statusLabel}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {task.can_update_status && onStatusChange && (
            <select
              aria-label={`Change status for ${task.task_key}`}
              value={task.status}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => {
                e.stopPropagation();
                onStatusChange(task, e.target.value);
              }}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 focus:border-blue-500 focus:outline-none cursor-pointer"
            >
              {TASK_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <h4 className="mt-2 text-sm font-semibold leading-snug text-slate-900">
        {task.title}
      </h4>

      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <FolderKanban className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <span className="truncate">{projectName}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-200/80 text-[10px] font-semibold text-slate-700">
            {getAssigneeInitials(assigneeName)}
          </span>
          <span className="truncate">{assigneeName}</span>
        </span>
        <span
          className={`inline-flex items-center gap-1.5 tabular-nums ${
            overdue ? 'font-semibold text-rose-600' : ''
          }`}
        >
          <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {overdue
            ? `Overdue · ${formatShortDueDate(task.due_date)}`
            : formatShortDueDate(task.due_date)}
        </span>
      </div>
    </div>
  );
}
