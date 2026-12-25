import { memo } from 'react';
import { AlertTriangle, CheckSquare, Flag, Repeat, Video } from 'lucide-react';

function CalendarEvent({ eventInfo }) {
  const { event, timeText, view } = eventInfo;
  const props = event.extendedProps || {};
  const isTask = props.source_type === 'TASK';
  const isMilestone = props.source_type === 'MILESTONE';
  const isOverdue = Boolean(props.is_overdue);
  const isCancelled = props.status === 'CANCELLED';
  const isRecurring = Boolean(props.is_recurring_instance);
  const isMeeting = props.event_type === 'MEETING';
  const isListView = view?.type?.startsWith('list');

  const Icon = isTask
    ? isOverdue
      ? AlertTriangle
      : CheckSquare
    : isMilestone
      ? Flag
      : isMeeting
        ? Video
        : null;

  if (isListView) {
    return (
      <div className="flex flex-wrap items-center gap-2 min-w-0 py-0.5">
        {Icon && <Icon className="h-3.5 w-3.5 shrink-0 opacity-80" />}
        <span className={`font-medium truncate ${isCancelled ? 'line-through text-slate-400' : 'text-slate-900'}`}>
          {event.title}
        </span>
        {isRecurring && (
          <Repeat className="h-3 w-3 shrink-0 text-slate-400" title="Recurring event" />
        )}
        {isTask && (
          <span className="text-[11px] font-medium text-amber-700 whitespace-nowrap">
            · Task deadline{isOverdue ? ' (Overdue)' : ''}
          </span>
        )}
        {isMilestone && (
          <span className="text-[11px] font-medium text-indigo-700 whitespace-nowrap">
            · Milestone
          </span>
        )}
        {props.location && !isTask && !isMilestone && (
          <span className="text-xs text-slate-500 truncate">· {props.location}</span>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1 min-w-0 px-0.5 leading-tight overflow-hidden">
      {Icon && <Icon className="h-3 w-3 shrink-0 opacity-90" />}
      {timeText && !event.allDay && (
        <span className="text-[10px] font-medium opacity-90 tabular-nums shrink-0">
          {timeText}
        </span>
      )}
      <span className={`truncate font-medium ${isCancelled ? 'line-through' : ''}`}>
        {event.title}
      </span>
      {isRecurring && <Repeat className="h-2.5 w-2.5 shrink-0 opacity-80 ml-auto" />}
    </div>
  );
}

export default memo(CalendarEvent);
