import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Ban,
  CalendarClock,
  Check,
  Clock,
  ExternalLink,
  FolderKanban,
  HelpCircle,
  MapPin,
  UsersRound,
  Video,
  X,
} from 'lucide-react';
import {
  formatDurationMinutes,
  formatEventTimeRange,
  fromDateTimeLocalValue,
  getEventStatusLabel,
  isSafeMeetingUrl,
  toDateTimeLocalValue,
} from '../../utils/calendarHelpers.js';
import InvitationStatus from './InvitationStatus.jsx';

export default function MeetingDetails({
  meeting,
  actorId = 1,
  onRsvp,
  onCancelMeeting,
  onReschedule,
  busy = false,
}) {
  const [rescheduling, setRescheduling] = useState(false);
  const [newStart, setNewStart] = useState(toDateTimeLocalValue(meeting?.start_datetime));
  const [newEnd, setNewEnd] = useState(toDateTimeLocalValue(meeting?.end_datetime));
  const [error, setError] = useState('');

  if (!meeting) return null;

  const isCancelled = meeting.status === 'CANCELLED';
  const myParticipant = (meeting.participants || []).find(
    (p) => Number(p.organization_membership) === Number(actorId)
  );
  const safeLink =
    meeting.meeting_link && isSafeMeetingUrl(meeting.meeting_link) ? meeting.meeting_link : '';
  const counts = meeting.participant_counts || {
    total: meeting.participants?.length || 0,
    accepted: 0,
    declined: 0,
    tentative: 0,
    pending: 0,
  };

  const handleRescheduleSubmit = async (e) => {
    e.preventDefault();
    const startIso = fromDateTimeLocalValue(newStart);
    const endIso = fromDateTimeLocalValue(newEnd);
    if (!startIso || !endIso || new Date(endIso) <= new Date(startIso)) {
      setError('End date/time must be later than start date/time.');
      return;
    }
    setError('');
    await onReschedule(meeting.id, startIso, endIso);
    setRescheduling(false);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="border-b border-slate-200 px-5 py-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1 font-medium text-blue-700">
                <Video className="h-3.5 w-3.5" />
                Meeting
              </span>
              <span>·</span>
              <span className={isCancelled ? 'text-rose-600 font-medium' : 'text-slate-600'}>
                {getEventStatusLabel(meeting.status)}
              </span>
              <span>·</span>
              <span className="tabular-nums">
                {formatDurationMinutes(meeting.start_datetime, meeting.end_datetime)}
              </span>
            </div>
            <h3 className={`mt-1 text-lg font-semibold text-slate-900 ${isCancelled ? 'line-through text-slate-500' : ''}`}>
              {meeting.title}
            </h3>
          </div>
          <Link
            to={`/calendar/events/${meeting.id}`}
            className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap shrink-0"
          >
            Full details →
          </Link>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            {formatEventTimeRange(meeting.start_datetime, meeting.end_datetime, meeting.all_day)}
          </span>
          {meeting.location && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-slate-400" />
              {meeting.location}
            </span>
          )}
          {meeting.related_team_detail && (
            <Link
              to={`/teams/${meeting.related_team_detail.id}`}
              className="inline-flex items-center gap-1.5 hover:text-slate-900"
            >
              <UsersRound className="h-3.5 w-3.5 text-slate-400" />
              {meeting.related_team_detail.name}
            </Link>
          )}
          {meeting.related_project_detail && (
            <Link
              to={`/projects/${meeting.related_project_detail.id}`}
              className="inline-flex items-center gap-1.5 hover:text-slate-900"
            >
              <FolderKanban className="h-3.5 w-3.5 text-slate-400" />
              {meeting.related_project_detail.name}
            </Link>
          )}
        </div>
      </div>

      <div className="divide-y divide-slate-100">
        {safeLink && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-blue-50/50 px-5 py-3">
            <span className="text-xs text-slate-700 truncate min-w-0">
              Online meeting link: <span className="font-mono text-[11px]">{safeLink}</span>
            </span>
            <a
              href={safeLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
            >
              Join link
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}

        <div className="px-5 py-4 space-y-3">
          {meeting.agenda && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Agenda
              </h4>
              <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-700">
                {meeting.agenda}
              </p>
            </div>
          )}
          {meeting.description && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Description
              </h4>
              <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-700">
                {meeting.description}
              </p>
            </div>
          )}
          <div className="text-xs text-slate-500">
            Organizer:{' '}
            <span className="font-medium text-slate-800">
              {meeting.created_by_detail?.full_name || meeting.created_by_detail?.name || 'Member'}
            </span>
          </div>
        </div>

        <div className="px-5 py-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Participants ({counts.total})
            </h4>
            <span className="text-[11px] text-slate-500 tabular-nums">
              {counts.accepted} accepted · {counts.tentative} tentative · {counts.declined} declined · {counts.pending} pending
            </span>
          </div>

          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {(meeting.participants || []).map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                <div className="min-w-0">
                  <span className="font-medium text-slate-800 truncate">
                    {p.member?.full_name || p.member?.name || `Member #${p.organization_membership}`}
                  </span>
                  {p.is_organizer && (
                    <span className="ml-1.5 text-[11px] text-slate-500">· Organizer</span>
                  )}
                </div>
                <InvitationStatus status={p.invitation_status} compact />
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 px-5 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-slate-600">Your RSVP:</span>
            <button
              type="button"
              disabled={busy || isCancelled}
              onClick={() => onRsvp(meeting.id, 'ACCEPTED')}
              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer disabled:opacity-50 ${
                myParticipant?.invitation_status === 'ACCEPTED'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
              }`}
            >
              <Check className="h-3 w-3" /> Accept
            </button>
            <button
              type="button"
              disabled={busy || isCancelled}
              onClick={() => onRsvp(meeting.id, 'TENTATIVE')}
              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer disabled:opacity-50 ${
                myParticipant?.invitation_status === 'TENTATIVE'
                  ? 'bg-amber-500 text-white border-amber-500'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-amber-50'
              }`}
            >
              <HelpCircle className="h-3 w-3" /> Tentative
            </button>
            <button
              type="button"
              disabled={busy || isCancelled}
              onClick={() => onRsvp(meeting.id, 'DECLINED')}
              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer disabled:opacity-50 ${
                myParticipant?.invitation_status === 'DECLINED'
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-rose-50'
              }`}
            >
              <X className="h-3 w-3" /> Decline
            </button>
          </div>

          <div className="flex items-center gap-2">
            {onReschedule && !isCancelled && (
              <button
                type="button"
                onClick={() => {
                  setNewStart(toDateTimeLocalValue(meeting.start_datetime));
                  setNewEnd(toDateTimeLocalValue(meeting.end_datetime));
                  setRescheduling((prev) => !prev);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <CalendarClock className="h-3.5 w-3.5" />
                Reschedule
              </button>
            )}
            {onCancelMeeting && !isCancelled && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onCancelMeeting(meeting.id)}
                className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
              >
                <Ban className="h-3.5 w-3.5" />
                Cancel
              </button>
            )}
          </div>
        </div>

        {rescheduling && (
          <form onSubmit={handleRescheduleSubmit} className="bg-slate-50 px-5 py-3 space-y-2.5">
            {error && <p className="text-xs text-rose-600">{error}</p>}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="datetime-local"
                value={newStart}
                onChange={(e) => setNewStart(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs tabular-nums"
              />
              <input
                type="datetime-local"
                value={newEnd}
                onChange={(e) => setNewEnd(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs tabular-nums"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRescheduling(false)}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-slate-900 px-3 py-1 text-xs font-medium text-white cursor-pointer"
              >
                Confirm new time
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
