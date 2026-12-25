import { memo } from 'react';
import { AlertCircle, Calendar, MessageSquare, Paperclip } from 'lucide-react';
import { getInitials } from '../../utils/organizationHelpers.js';
import { formatShortDate } from '../../utils/projectHelpers.js';
import { TASK_PRIORITY_DOT } from '../../utils/taskHelpers.js';

const PRIORITY_BADGE_STYLES = {
  low: 'kanban-priority-low',
  medium: 'kanban-priority-medium',
  high: 'kanban-priority-high',
  critical: 'kanban-priority-critical',
};

const AVATAR_TONES = [
  'bg-indigo-100 text-indigo-700',
  'bg-sky-100 text-sky-700',
  'bg-emerald-100 text-emerald-700',
  'bg-amber-100 text-amber-700',
  'bg-violet-100 text-violet-700',
  'bg-rose-100 text-rose-700',
];

function getAvatarTone(name) {
  const str = String(name || '');
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) | 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

function TaskCard({
  task,
  onClick,
  isDragging = false,
  isSelected = false,
  dragAttributes = {},
  dragListeners = {},
  setNodeRef,
  style,
}) {
  const priorityDot = TASK_PRIORITY_DOT[task.priority] || 'bg-slate-400';
  const priorityBadge =
    PRIORITY_BADGE_STYLES[task.priority] || PRIORITY_BADGE_STYLES.low;
  const assigneeName = task.assignee_details?.full_name || 'Unassigned';
  const avatarUrl = task.assignee_details?.avatar_url || null;
  const avatarTone = task.assignee_details
    ? getAvatarTone(assigneeName)
    : 'bg-slate-100 text-slate-400';

  const stateClasses = isDragging
    ? 'kanban-task-card--dragging'
    : isSelected
      ? 'kanban-task-card--selected'
      : 'hover:-translate-y-px';

  return (
    <article
      ref={setNodeRef}
      style={style}
      {...dragAttributes}
      {...dragListeners}
      role="button"
      tabIndex={0}
      aria-pressed={isSelected}
      onClick={(e) => {
        if (onClick) onClick(task, e);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.(task, e);
        }
      }}
      data-task-id={task.id}
      data-task-key={task.task_key}
      className={`kanban-task-card group cursor-grab rounded-xl border p-3.5 text-left transition-[transform,box-shadow,border-color,background-color] duration-150 ease-out active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
        task.is_overdue ? 'kanban-task-card--overdue' : ''
      } ${stateClasses}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-medium tracking-tight text-slate-500">
          {task.task_key}
        </span>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold capitalize leading-none ${priorityBadge}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${priorityDot}`} aria-hidden="true" />
          {task.priority_label || task.priority}
        </span>
      </div>

      <h4 className="mt-2 line-clamp-2 text-[13.5px] font-semibold leading-snug text-slate-900 transition-colors group-hover:text-blue-600">
        {task.title}
      </h4>

      {Array.isArray(task.tags) && task.tags.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {task.tags.slice(0, 3).map((tag) => (
            <span
              key={tag.id || tag.name}
              className="kanban-tag-chip inline-flex max-w-[140px] items-center gap-1 truncate rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium"
            >
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: tag.color || '#64748B' }}
                aria-hidden="true"
              />
              <span className="truncate">{tag.name}</span>
            </span>
          ))}
          {task.tags.length > 3 && (
            <span className="text-[10.5px] font-medium text-slate-400">
              +{task.tags.length - 3}
            </span>
          )}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span
            title={assigneeName}
            className={`flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full text-[10px] font-semibold ring-1 ring-inset ring-black/5 ${avatarTone}`}
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={assigneeName}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
            ) : task.assignee_details ? (
              getInitials(assigneeName)
            ) : (
              '—'
            )}
          </span>
          {task.due_date ? (
            <span
              className={`inline-flex items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-[11px] tabular-nums ${
                task.is_overdue
                  ? 'kanban-due-overdue font-semibold'
                  : 'text-slate-500'
              }`}
            >
              {task.is_overdue ? (
                <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
              ) : (
                <Calendar className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
              )}
              {formatShortDate(task.due_date).replace(/,\s*\d{4}$/, '')}
            </span>
          ) : (
            <span className="text-[11px] text-slate-400">No date</span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2 text-[11px] font-medium text-slate-400 tabular-nums">
          {(task.comments_count || 0) > 0 && (
            <span
              className="inline-flex items-center gap-0.5 transition-colors group-hover:text-slate-600"
              aria-label={`${task.comments_count} comments`}
            >
              <MessageSquare className="h-3 w-3" aria-hidden="true" />
              {task.comments_count}
            </span>
          )}
          {(task.attachments_count || 0) > 0 && (
            <span
              className="inline-flex items-center gap-0.5 transition-colors group-hover:text-slate-600"
              aria-label={`${task.attachments_count} attachments`}
            >
              <Paperclip className="h-3 w-3" aria-hidden="true" />
              {task.attachments_count}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

export default memo(TaskCard);
