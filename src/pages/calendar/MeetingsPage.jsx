import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, ExternalLink, MapPin, Plus, Search, Users, Video } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  extractApiErrorMessage,
  listOrganizationEmployees,
} from '../../services/organizationService.js';
import { listProjects } from '../../services/projectService.js';
import { listTeams } from '../../services/teamService.js';
import {
  acceptMeeting,
  cancelMeeting,
  createMeeting,
  declineMeeting,
  listMeetings,
  rescheduleMeeting,
  tentativeMeeting,
} from '../../services/calendarService.js';
import { formatDurationMinutes, formatEventTimeRange } from '../../utils/calendarHelpers.js';
import EventModal from '../../components/calendar/EventModal.jsx';
import InvitationStatus from '../../components/calendar/InvitationStatus.jsx';
import MeetingDetails from '../../components/calendar/MeetingDetails.jsx';
import MeetingForm from '../../components/calendar/MeetingForm.jsx';
import MeetingCard from '../../components/meetings/MeetingCard.jsx';
import MeetingCalendar from '../../components/meetings/MeetingCalendar.jsx';

export default function MeetingsPage() {
  const { activeOrgId, showToast } = useOrganization();
  const [meetings, setMeetings] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [teams, setTeams] = useState([]);
  const [projects, setProjects] = useState([]);
  const [actorId, setActorId] = useState(1);

  const [tab, setTab] = useState('upcoming');
  const [viewMode, setViewMode] = useState('split');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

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

  const fetchMeetings = useCallback(async () => {
    if (!activeOrgId) return;
    setLoading(true);
    setError('');
    try {
      const data = await listMeetings({ organization: activeOrgId }, actorId);
      const rows = Array.isArray(data?.results) ? data.results : [];
      setMeetings(rows);
      setSelectedId((prev) => (prev && rows.some((m) => m.id === prev) ? prev : rows[0]?.id ?? null));
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load meetings.'));
    } finally {
      setLoading(false);
    }
  }, [activeOrgId, actorId]);

  useEffect(() => {
    fetchMeetings();
  }, [fetchMeetings]);

  const filtered = useMemo(() => {
    const now = new Date();
    const q = search.trim().toLowerCase();
    return meetings
      .filter((m) => {
        const isPast = new Date(m.end_datetime) < now || m.status === 'COMPLETED';
        if (tab === 'upcoming' && (isPast || m.status === 'CANCELLED')) return false;
        if (tab === 'past' && !isPast) return false;
        if (tab === 'cancelled' && m.status !== 'CANCELLED') return false;
        if (!q) return true;
        return `${m.title || ''} ${m.agenda || ''} ${m.location || ''}`.toLowerCase().includes(q);
      })
      .sort((a, b) =>
        tab === 'past'
          ? b.start_datetime.localeCompare(a.start_datetime)
          : a.start_datetime.localeCompare(b.start_datetime)
      );
  }, [meetings, search, tab]);

  const selectedMeeting =
    filtered.find((m) => m.id === selectedId) ||
    meetings.find((m) => m.id === selectedId) ||
    filtered[0] ||
    null;

  const handleCreate = async (payload) => {
    setBusy(true);
    try {
      const created = await createMeeting({ ...payload, organization: activeOrgId }, actorId);
      setCreateOpen(false);
      showToast('Meeting scheduled.');
      await fetchMeetings();
      setSelectedId(created.id);
      setTab('upcoming');
    } finally {
      setBusy(false);
    }
  };

  const handleRsvp = async (meetingId, status) => {
    setBusy(true);
    try {
      if (status === 'ACCEPTED') await acceptMeeting(meetingId, actorId);
      else if (status === 'DECLINED') await declineMeeting(meetingId, actorId);
      else await tentativeMeeting(meetingId, actorId);
      showToast(`RSVP updated to ${status.toLowerCase()}.`);
      fetchMeetings();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to update RSVP.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async (meetingId) => {
    setBusy(true);
    try {
      await cancelMeeting(meetingId, actorId);
      showToast('Meeting cancelled.');
      fetchMeetings();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to cancel meeting.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleReschedule = async (meetingId, startIso, endIso) => {
    setBusy(true);
    try {
      await rescheduleMeeting(meetingId, startIso, endIso, actorId);
      showToast('Meeting rescheduled.');
      fetchMeetings();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to reschedule meeting.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Meetings</h1>
          <p className="mt-1 text-sm text-slate-500">
            Schedule meetings, manage agendas, invite teams, and track participant RSVPs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {employees.length > 0 && (
            <label className="flex items-center gap-2 text-xs text-slate-500">
              <span>Viewing as</span>
              <select
                value={actorId}
                onChange={(e) => setActorId(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.full_name || emp.name || emp.email}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Schedule Meeting
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Link
          to="/meeting-minutes"
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700"
        >
          Meeting Minutes
        </Link>
        <Link
          to="/decisions"
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700"
        >
          Decision Register
        </Link>
        <Link
          to="/analytics/meetings"
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700"
        >
          Meeting Analytics
        </Link>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 self-start">
            {[
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'past', label: 'Past' },
              { id: 'cancelled', label: 'Cancelled' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  tab === item.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 self-start">
            {[
              { id: 'split', label: 'Split' },
              { id: 'cards', label: 'Cards' },
              { id: 'schedule', label: 'Schedule' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setViewMode(item.id)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === item.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search meetings..."
            className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
          />
        </div>
      </div>

      {viewMode === 'cards' ? (
        filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-12 text-center text-xs text-slate-500">
            No {tab} meetings found.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((m) => (
              <MeetingCard key={m.id} meeting={m} />
            ))}
          </div>
        )
      ) : viewMode === 'schedule' ? (
        <MeetingCalendar meetings={filtered} />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            {loading ? (
              <div className="space-y-3 p-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-16 rounded-lg bg-slate-100 animate-pulse" />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <div className="px-4 py-12 text-center">
                <Video className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-700">No {tab} meetings</p>
                <p className="mt-1 text-xs text-slate-500">
                  Schedule a meeting to invite team members and track RSVPs.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {filtered.map((m) => {
                  const selected = selectedMeeting?.id === m.id;
                  const myPart = (m.participants || []).find(
                    (p) => Number(p.organization_membership) === Number(actorId)
                  );
                  return (
                    <li key={m.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(m.id)}
                        className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer ${
                          selected ? 'bg-blue-50/70 border-l-2 border-l-blue-600' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className={`text-sm font-medium truncate ${m.status === 'CANCELLED' ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                            {m.title}
                          </p>
                          {myPart && <InvitationStatus status={myPart.invitation_status} compact />}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock className="h-3 w-3" />
                            {formatEventTimeRange(m.start_datetime, m.end_datetime, m.all_day)}
                          </span>
                          <span className="tabular-nums">
                            · {formatDurationMinutes(m.start_datetime, m.end_datetime)}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Users className="h-3 w-3" />
                            {m.participant_counts?.accepted ?? 0}/{m.participant_counts?.total ?? 0} accepted
                          </span>
                          {m.location && (
                            <span className="inline-flex items-center gap-1 truncate">
                              <MapPin className="h-3 w-3" />
                              {m.location}
                            </span>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="min-w-0 space-y-3">
            {selectedMeeting ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-2.5 text-xs">
                  <span className="font-medium text-blue-900">
                    Open full agenda, structured minutes, action items, and attendance tracking.
                  </span>
                  <Link
                    to={`/meetings/${selectedMeeting.id}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 font-medium text-white hover:bg-blue-700"
                  >
                    Open Workspace
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
                <MeetingDetails
                  meeting={selectedMeeting}
                  actorId={actorId}
                  busy={busy}
                  onRsvp={handleRsvp}
                  onCancelMeeting={handleCancel}
                  onReschedule={handleReschedule}
                />
              </>
            ) : (
              <div className="flex h-64 items-center justify-center rounded-xl border border-slate-200 bg-white text-sm text-slate-500">
                Select a meeting to view agenda and RSVP details.
              </div>
            )}
          </div>
        </div>
      )}

      <EventModal
        open={createOpen}
        title="Schedule Meeting"
        subtitle="Set date, duration, agenda, optional external URL, and invite participants."
        onClose={() => setCreateOpen(false)}
      >
        <MeetingForm
          employees={employees}
          teams={teams}
          projects={projects}
          actorId={actorId}
          submitting={busy}
          onSubmit={handleCreate}
          onCancel={() => setCreateOpen(false)}
        />
      </EventModal>
    </div>
  );
}
