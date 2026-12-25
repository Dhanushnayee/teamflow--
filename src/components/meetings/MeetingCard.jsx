import { Link } from 'react-router-dom';
import { CalendarClock, Clock, MapPin, Users } from 'lucide-react';
import { formatDurationMinutes, formatEventTimeRange } from '../../utils/calendarHelpers.js';
import { MEETING_TYPE_LABELS } from '../../utils/meetingHelpers.js';

export default function MeetingCard({ meeting, metadata }) {
  const isCancelled = meeting.status === 'CANCELLED';
  const typeLabel = MEETING_TYPE_LABELS[metadata?.meeting_type] || 'Meeting';

  return (
    <article className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-blue-300">
      <div className="flex items-start justify-between gap-2">
        <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-blue-700">
          {typeLabel}
        </span>
        <span
          className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${
            isCancelled
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : meeting.status === 'COMPLETED'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-slate-200 bg-slate-50 text-slate-600'
          }`}
        >
          {meeting.status}
        </span>
      </div>

      <Link
        to={`/meetings/${meeting.id}`}
        className={`mt-3 text-sm font-semibold hover:text-blue-700 ${
          isCancelled ? 'line-through text-slate-400' : 'text-slate-900'
        }`}
      >
        {meeting.title}
      </Link>
      {meeting.description && (
        <p className="mt-1 line-clamp-2 text-xs text-slate-500">{meeting.description}</p>
      )}

      <div className="mt-3 space-y-1 text-xs text-slate-500">
        <p className="flex items-center gap-1.5 tabular-nums">
          <CalendarClock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          {formatEventTimeRange(meeting.start_datetime, meeting.end_datetime, meeting.all_day)}
        </p>
        <p className="flex items-center gap-1.5 tabular-nums">
          <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          {formatDurationMinutes(meeting.start_datetime, meeting.end_datetime)}
        </p>
        {meeting.location && (
          <p className="flex items-center gap-1.5 truncate">
            <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {meeting.location}
          </p>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px]">
        <span className="inline-flex items-center gap-1 text-slate-500 tabular-nums">
          <Users className="h-3.5 w-3.5" aria-hidden="true" />
          {meeting.participant_counts?.total ?? meeting.participants?.length ?? 0} participants
        </span>
        <div className="flex items-center gap-2 font-medium text-blue-600">
          <Link to={`/meetings/${meeting.id}/agenda`} className="hover:underline">Agenda</Link>
          <Link to={`/meetings/${meeting.id}/minutes`} className="hover:underline">Minutes</Link>
          <Link to={`/meetings/${meeting.id}/action-items`} className="hover:underline">Actions</Link>
        </div>
      </div>
    </article>
  );
}
