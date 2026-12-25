import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Ban,
  Bell,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  FolderKanban,
  MapPin,
  Repeat,
  Trash2,
  UserPlus,
  UsersRound,
} from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  extractApiErrorMessage,
  listOrganizationEmployees,
} from '../../services/organizationService.js';
import { listProjects } from '../../services/projectService.js';
import { listTeams } from '../../services/teamService.js';
import {
  acceptMeeting,
  addEventParticipant,
  createCalendarEvent,
  createReminder,
  declineMeeting,
  deleteCalendarEvent,
  deleteReminder,
  getCalendarEvent,
  removeEventParticipant,
  tentativeMeeting,
  updateCalendarEvent,
} from '../../services/calendarService.js';
import {
  REMINDER_TYPE_OPTIONS,
  formatEventTimeRange,
  formatRecurrenceSummary,
  getEventStatusLabel,
  getEventTypeStyle,
  isSafeMeetingUrl,
} from '../../utils/calendarHelpers.js';
import EventForm from '../../components/calendar/EventForm.jsx';
import EventModal from '../../components/calendar/EventModal.jsx';
import InvitationStatus from '../../components/calendar/InvitationStatus.jsx';

export default function EventDetailsPage() {
  const { eventId } = useParams();
  const [searchParams] = useSearchParams();
  const occurrenceDate = searchParams.get('occurrence_date');
  const navigate = useNavigate();
  const { activeOrgId, showToast } = useOrganization();

  const [event, setEvent] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [teams, setTeams] = useState([]);
  const [projects, setProjects] = useState([]);
  const [actorId, setActorId] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [addMemberId, setAddMemberId] = useState('');
  const [newReminderType, setNewReminderType] = useState('15_MIN');

  const fetchEvent = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getCalendarEvent(eventId, actorId);
      setEvent(data);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Unable to load event details.'));
    } finally {
      setLoading(false);
    }
  }, [actorId, eventId]);

  useEffect(() => {
    fetchEvent();
  }, [fetchEvent]);

  useEffect(() => {
    if (!activeOrgId) return undefined;
    let active = true;
    Promise.all([
      listOrganizationEmployees(activeOrgId, { page_size: 50 }).catch(() => ({ results: [] })),
      listTeams({ organization: activeOrgId, page_size: 50 }).catch(() => ({ results: [] })),
      listProjects({ organization: activeOrgId, page_size: 50 }).catch(() => ({ results: [] })),
    ]).then(([empRes, teamRes, projRes]) => {
      if (!active) return;
      const empRows = Array.isArray(empRes?.results) ? empRes.results : [];
      setEmployees(empRows);
      setTeams(Array.isArray(teamRes?.results) ? teamRes.results : []);
      setProjects(Array.isArray(projRes?.results) ? projRes.results : []);
      if (empRows.length > 0) {
        setActorId((prev) =>
          empRows.some((e) => Number(e.id) === Number(prev)) ? prev : empRows[0].id
        );
      }
    });
    return () => {
      active = false;
    };
  }, [activeOrgId]);

  const handleUpdate = async (payload) => {
    setBusy(true);
    try {
      const updated = await updateCalendarEvent(event.id, payload, actorId);
      setEditOpen(false);
      showToast('Event updated.');
      if (updated.id !== event.id) {
        navigate(`/calendar/events/${updated.id}`);
      } else {
        setEvent(updated);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicate = async () => {
    if (!event) return;
    setBusy(true);
    try {
      const created = await createCalendarEvent(
        {
          organization: event.organization,
          title: `${event.title} (Copy)`,
          description: event.description,
          agenda: event.agenda,
          event_type: event.event_type,
          visibility: event.visibility,
          status: 'SCHEDULED',
          start_datetime: event.start_datetime,
          end_datetime: event.end_datetime,
          all_day: event.all_day,
          timezone: event.timezone,
          location: event.location,
          meeting_link: event.meeting_link,
          related_project: event.related_project,
          related_team: event.related_team,
        },
        actorId
      );
      setEditOpen(false);
      showToast('Event duplicated.');
      navigate(`/calendar/events/${created.id}`);
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to duplicate event.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelEvent = async () => {
    setBusy(true);
    try {
      const updated = await updateCalendarEvent(event.id, { status: 'CANCELLED' }, actorId);
      setEvent(updated);
      showToast('Event cancelled.');
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to cancel event.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      await deleteCalendarEvent(event.id, actorId);
      showToast('Event deleted.');
      navigate('/calendar');
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to delete event.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRsvp = async (status) => {
    setBusy(true);
    try {
      if (status === 'ACCEPTED') await acceptMeeting(event.id, actorId);
      else if (status === 'DECLINED') await declineMeeting(event.id, actorId);
      else await tentativeMeeting(event.id, actorId);
      showToast(`RSVP updated to ${status.toLowerCase()}.`);
      fetchEvent();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to update RSVP.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddParticipant = async () => {
    if (!addMemberId) return;
    setBusy(true);
    try {
      await addEventParticipant(event.id, Number(addMemberId), actorId);
      setAddMemberId('');
      showToast('Participant added.');
      fetchEvent();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to add participant.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveParticipant = async (participantId) => {
    setBusy(true);
    try {
      await removeEventParticipant(event.id, participantId, actorId);
      showToast('Participant removed.');
      fetchEvent();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to remove participant.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddReminder = async () => {
    if (!newReminderType) return;
    setBusy(true);
    try {
      await createReminder({ event: event.id, reminder_type: newReminderType }, actorId);
      showToast('Reminder scheduled.');
      fetchEvent();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to create reminder.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteReminder = async (reminderId) => {
    setBusy(true);
    try {
      await deleteReminder(reminderId, actorId);
      showToast('Reminder removed.');
      fetchEvent();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to remove reminder.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1000px] space-y-4">
        <div className="h-8 w-40 rounded-lg bg-slate-200 animate-pulse" />
        <div className="h-72 rounded-xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (error || !event) {
    return (
      <div className="mx-auto max-w-[800px] space-y-4">
        <Link
          to="/calendar"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Calendar
        </Link>
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
          {error || 'Event not found.'}
        </div>
      </div>
    );
  }

  const style = getEventTypeStyle(event.event_type);
  const safeLink = event.meeting_link && isSafeMeetingUrl(event.meeting_link) ? event.meeting_link : '';
  const participantIds = new Set((event.participants || []).map((p) => Number(p.organization_membership)));
  const invitableEmployees = employees.filter((e) => !participantIds.has(Number(e.id)));

  return (
    <div className="mx-auto max-w-[1040px] space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/calendar"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Calendar
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Edit3 className="h-3.5 w-3.5" /> Edit
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleDuplicate}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" /> Duplicate
          </button>
          {event.status !== 'CANCELLED' && (
            <button
              type="button"
              disabled={busy}
              onClick={handleCancelEvent}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-white px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-50 cursor-pointer"
            >
              <Ban className="h-3.5 w-3.5" /> Cancel
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={handleDelete}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className={`inline-flex items-center gap-1.5 font-medium ${style.textClass}`}>
              <span className={`h-2 w-2 rounded-full ${style.dotClass}`} />
              {style.label}
            </span>
            <span>·</span>
            <span>{getEventStatusLabel(event.status)}</span>
            <span>·</span>
            <span>{event.visibility}</span>
            {occurrenceDate && (
              <>
                <span>·</span>
                <span className="font-medium text-amber-700">Occurrence {occurrenceDate}</span>
              </>
            )}
          </div>
          <h1 className={`mt-2 text-2xl font-semibold tracking-tight ${event.status === 'CANCELLED' ? 'line-through text-slate-400' : 'text-slate-900'}`}>
            {event.title}
          </h1>

          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              {formatEventTimeRange(event.start_datetime, event.end_datetime, event.all_day)} ({event.timezone || 'UTC'})
            </span>
            {event.location && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                {event.location}
              </span>
            )}
            {event.recurrence_rule && event.recurrence_rule.frequency !== 'NONE' && (
              <span className="inline-flex items-center gap-1.5">
                <Repeat className="h-3.5 w-3.5 text-slate-400" />
                {formatRecurrenceSummary(event.recurrence_rule)}
              </span>
            )}
            {event.related_team_detail && (
              <Link
                to={`/teams/${event.related_team_detail.id}`}
                className="inline-flex items-center gap-1.5 hover:text-slate-900"
              >
                <UsersRound className="h-3.5 w-3.5 text-slate-400" />
                {event.related_team_detail.name}
              </Link>
            )}
            {event.related_project_detail && (
              <Link
                to={`/projects/${event.related_project_detail.id}`}
                className="inline-flex items-center gap-1.5 hover:text-slate-900"
              >
                <FolderKanban className="h-3.5 w-3.5 text-slate-400" />
                {event.related_project_detail.name}
              </Link>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-[minmax(0,1fr)_320px] lg:divide-x lg:divide-y-0">
          <div className="p-6 space-y-5">
            {safeLink && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50/50 px-4 py-3">
                <span className="text-xs text-slate-700 truncate min-w-0 font-mono">{safeLink}</span>
                <a
                  href={safeLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
                >
                  Open link <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            )}

            {event.agenda && (
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Agenda</h2>
                <p className="mt-1.5 whitespace-pre-line text-sm text-slate-700 leading-relaxed">
                  {event.agenda}
                </p>
              </div>
            )}

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Description</h2>
              <p className="mt-1.5 whitespace-pre-line text-sm text-slate-700 leading-relaxed">
                {event.description || 'No description provided.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
              <span className="text-xs font-medium text-slate-600 mr-1">Your response:</span>
              {['ACCEPTED', 'TENTATIVE', 'DECLINED'].map((status) => (
                <button
                  key={status}
                  type="button"
                  disabled={busy}
                  onClick={() => handleRsvp(status)}
                  className="rounded-md border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {status === 'ACCEPTED' ? 'Accept' : status === 'TENTATIVE' ? 'Tentative' : 'Decline'}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-200 bg-slate-50/40">
            <div className="p-5 space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Participants ({event.participants?.length || 0})
              </h2>
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                {(event.participants || []).map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-800 truncate">
                        {p.member?.full_name || p.member?.name || `Member #${p.organization_membership}`}
                      </p>
                      {p.is_organizer && <p className="text-[10px] text-slate-500">Organizer</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <InvitationStatus status={p.invitation_status} compact />
                      {!p.is_organizer && (
                        <button
                          type="button"
                          onClick={() => handleRemoveParticipant(p.id)}
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          title="Remove participant"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>

              {invitableEmployees.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <select
                    value={addMemberId}
                    onChange={(e) => setAddMemberId(e.target.value)}
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
                  >
                    <option value="">Add participant...</option>
                    {invitableEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.full_name || emp.name || emp.email}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!addMemberId || busy}
                    onClick={handleAddParticipant}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white disabled:opacity-40 cursor-pointer"
                  >
                    <UserPlus className="h-3 w-3" /> Add
                  </button>
                </div>
              )}
            </div>

            <div className="p-5 space-y-3">
              <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <Bell className="h-3.5 w-3.5" /> Reminders
              </h2>
              {(event.reminders || []).length === 0 ? (
                <p className="text-xs text-slate-500">No reminders configured.</p>
              ) : (
                <ul className="space-y-1.5">
                  {event.reminders.map((r) => (
                    <li
                      key={r.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      <span className="truncate text-slate-700">
                        {REMINDER_TYPE_OPTIONS.find((o) => o.value === r.reminder_type)?.label || r.reminder_type}
                        {r.is_sent && <span className="ml-1.5 text-emerald-700">· Sent</span>}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteReminder(r.id)}
                        className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Delete reminder"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex items-center gap-1.5">
                <select
                  value={newReminderType}
                  onChange={(e) => setNewReminderType(e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
                >
                  {REMINDER_TYPE_OPTIONS.filter((o) => o.value && o.value !== 'CUSTOM').map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleAddReminder}
                  className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <EventModal
        open={editOpen}
        title="Edit Event"
        subtitle={
          occurrenceDate
            ? `Editing recurring occurrence on ${occurrenceDate}.`
            : 'Update schedule, details, or linked project/team.'
        }
        onClose={() => setEditOpen(false)}
      >
        <EventForm
          initialEvent={event}
          occurrenceDate={occurrenceDate}
          employees={employees}
          teams={teams}
          projects={projects}
          actorId={actorId}
          submitting={busy}
          onSubmit={handleUpdate}
          onCancel={() => setEditOpen(false)}
          onDuplicate={handleDuplicate}
        />
      </EventModal>
    </div>
  );
}
