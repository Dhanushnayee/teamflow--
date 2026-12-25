import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import interactionPlugin from '@fullcalendar/interaction';
import { AlertCircle } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  extractApiErrorMessage,
  listOrganizationEmployees,
} from '../../services/organizationService.js';
import { listProjects } from '../../services/projectService.js';
import { listTeams } from '../../services/teamService.js';
import {
  createCalendarEvent,
  createMeeting,
  listCalendarEvents,
  listMyEvents,
  listOrganizationEvents,
  listProjectEvents,
  listTeamEvents,
  updateCalendarEvent,
} from '../../services/calendarService.js';
import {
  EVENT_TYPE_STYLES,
  toFullCalendarEvent,
} from '../../utils/calendarHelpers.js';
import CalendarEvent from '../../components/calendar/CalendarEvent.jsx';
import CalendarFilters from '../../components/calendar/CalendarFilters.jsx';
import CalendarToolbar from '../../components/calendar/CalendarToolbar.jsx';
import EventForm from '../../components/calendar/EventForm.jsx';
import EventModal from '../../components/calendar/EventModal.jsx';
import MeetingForm from '../../components/calendar/MeetingForm.jsx';
import UpcomingEventsWidget from '../../components/calendar/UpcomingEventsWidget.jsx';

const CALENDAR_PLUGINS = [dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin];

const SCOPE_META = {
  all: {
    title: 'Calendar',
    subtitle: 'Unified view of events, meetings, task deadlines, and project milestones.',
    defaultVisibility: 'TEAM',
  },
  my: {
    title: 'My Calendar',
    subtitle: 'Your personal schedule, invited meetings, and assigned task deadlines.',
    defaultVisibility: 'PERSONAL',
  },
  team: {
    title: 'Team Calendar',
    subtitle: 'Shared team events, recurring syncs, and team-linked deadlines.',
    defaultVisibility: 'TEAM',
  },
  project: {
    title: 'Project Calendar',
    subtitle: 'Project milestones, task due dates, and delivery review meetings.',
    defaultVisibility: 'PROJECT',
  },
  organization: {
    title: 'Organization Calendar',
    subtitle: 'Company-wide announcements, holidays, and all-hands meetings.',
    defaultVisibility: 'ORGANIZATION',
  },
};

const EMPTY_FILTERS = {
  search: '',
  type: '',
  status: '',
  team_id: '',
  project_id: '',
};

export default function CalendarPage({ scope = 'all' }) {
  const navigate = useNavigate();
  const calendarRef = useRef(null);
  const { activeOrgId, showToast } = useOrganization();

  const [activeView, setActiveView] = useState('dayGridMonth');
  const [calendarTitle, setCalendarTitle] = useState('');
  const [dateRange, setDateRange] = useState({ start: '', end: '' });
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [employees, setEmployees] = useState([]);
  const [teams, setTeams] = useState([]);
  const [projects, setProjects] = useState([]);
  const [actorId, setActorId] = useState(1);

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [meetingModalOpen, setMeetingModalOpen] = useState(false);
  const [selectedStart, setSelectedStart] = useState('');
  const [selectedEnd, setSelectedEnd] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const meta = SCOPE_META[scope] || SCOPE_META.all;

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

  const fetchEvents = useCallback(async () => {
    if (!activeOrgId) return;
    setLoading(true);
    setError('');
    try {
      const params = {
        organization: activeOrgId,
        start: dateRange.start || undefined,
        end: dateRange.end || undefined,
        type: filters.type || undefined,
        status: filters.status || undefined,
        team_id: filters.team_id || undefined,
        project_id: filters.project_id || undefined,
      };
      const fetcher =
        scope === 'my'
          ? listMyEvents
          : scope === 'team'
            ? listTeamEvents
            : scope === 'project'
              ? listProjectEvents
              : scope === 'organization'
                ? listOrganizationEvents
                : listCalendarEvents;

      const data = await fetcher(params, actorId);
      setEvents(Array.isArray(data?.results) ? data.results : []);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load calendar events.'));
    } finally {
      setLoading(false);
    }
  }, [activeOrgId, actorId, dateRange.end, dateRange.start, filters.project_id, filters.status, filters.team_id, filters.type, scope]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  const filteredEvents = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    if (!q) return events;
    return events.filter((ev) => {
      const hay = `${ev.title || ''} ${ev.description || ''} ${ev.location || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [events, filters.search]);

  const fullCalendarEvents = useMemo(
    () => filteredEvents.map(toFullCalendarEvent),
    [filteredEvents]
  );

  const handleDatesSet = useCallback((arg) => {
    setCalendarTitle(arg.view.title);
    setDateRange({
      start: arg.start.toISOString(),
      end: arg.end.toISOString(),
    });
  }, []);

  const renderEventContent = useCallback(
    (eventInfo) => <CalendarEvent eventInfo={eventInfo} />,
    []
  );

  const handleViewChange = (nextView) => {
    setActiveView(nextView);
    calendarRef.current?.getApi()?.changeView(nextView);
  };

  const handlePrev = () => calendarRef.current?.getApi()?.prev();
  const handleNext = () => calendarRef.current?.getApi()?.next();
  const handleToday = () => calendarRef.current?.getApi()?.today();

  const handleDateClick = (arg) => {
    const startDate = new Date(arg.date);
    if (arg.allDay) {
      startDate.setHours(10, 0, 0, 0);
    }
    const endDate = new Date(startDate.getTime() + 60 * 60000);
    setSelectedStart(startDate.toISOString());
    setSelectedEnd(endDate.toISOString());
    setEventModalOpen(true);
  };

  const handleEventClick = (arg) => {
    const props = arg.event.extendedProps || {};
    if ((props.source_type === 'TASK' || props.source_type === 'MILESTONE') && props.link_url) {
      navigate(props.link_url);
      return;
    }
    const query = props.occurrence_date
      ? `?occurrence_date=${encodeURIComponent(props.occurrence_date)}`
      : '';
    navigate(`/calendar/events/${props.rawId}${query}`);
  };

  const handleEventDrop = async (info) => {
    const props = info.event.extendedProps || {};
    if (props.source_type !== 'EVENT') {
      info.revert();
      return;
    }
    const startIso = info.event.start?.toISOString();
    const endIso = info.event.end
      ? info.event.end.toISOString()
      : new Date((info.event.start?.getTime() || Date.now()) + 60 * 60000).toISOString();
    try {
      await updateCalendarEvent(
        props.rawId,
        {
          start_datetime: startIso,
          end_datetime: endIso,
          all_day: info.event.allDay,
          ...(props.is_recurring_instance && props.occurrence_date
            ? { edit_scope: 'this', occurrence_date: props.occurrence_date }
            : {}),
        },
        actorId
      );
      showToast('Event rescheduled.');
      fetchEvents();
    } catch (err) {
      info.revert();
      showToast(extractApiErrorMessage(err, 'Unable to reschedule event.'), 'error');
    }
  };

  const handleEventResize = async (info) => {
    const props = info.event.extendedProps || {};
    if (props.source_type !== 'EVENT') {
      info.revert();
      return;
    }
    try {
      await updateCalendarEvent(
        props.rawId,
        {
          start_datetime: info.event.start?.toISOString(),
          end_datetime: info.event.end?.toISOString(),
          ...(props.is_recurring_instance && props.occurrence_date
            ? { edit_scope: 'this', occurrence_date: props.occurrence_date }
            : {}),
        },
        actorId
      );
      showToast('Event duration updated.');
      fetchEvents();
    } catch (err) {
      info.revert();
      showToast(extractApiErrorMessage(err, 'Unable to resize event.'), 'error');
    }
  };

  const handleCreateEvent = async (payload) => {
    setSubmitting(true);
    try {
      await createCalendarEvent({ ...payload, organization: activeOrgId }, actorId);
      setEventModalOpen(false);
      showToast('Event created.');
      fetchEvents();
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateMeeting = async (payload) => {
    setSubmitting(true);
    try {
      await createMeeting({ ...payload, organization: activeOrgId }, actorId);
      setMeetingModalOpen(false);
      showToast('Meeting scheduled.');
      fetchEvents();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{meta.title}</h1>
          <p className="mt-1 text-sm text-slate-500">{meta.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {employees.length > 0 && (
            <label className="flex items-center gap-2 text-xs text-slate-500">
              <span className="whitespace-nowrap">Viewing as</span>
              <select
                value={actorId}
                onChange={(e) => setActorId(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-slate-400 focus:outline-none"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.full_name || emp.name || emp.email}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_290px]">
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden min-w-0">
          <CalendarToolbar
            title={calendarTitle || meta.title}
            activeView={activeView}
            onViewChange={handleViewChange}
            onPrev={handlePrev}
            onNext={handleNext}
            onToday={handleToday}
            onCreateEvent={() => {
              setSelectedStart('');
              setSelectedEnd('');
              setEventModalOpen(true);
            }}
            onScheduleMeeting={() => {
              setSelectedStart('');
              setMeetingModalOpen(true);
            }}
          />
          <CalendarFilters
            scope={scope}
            filters={filters}
            onChange={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
            onReset={() => setFilters(EMPTY_FILTERS)}
            teams={teams}
            projects={projects}
          />

          <div className="teamflow-fc relative p-3 sm:p-4 overflow-x-auto">
            {loading && events.length === 0 && (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-white/70">
                <span className="text-xs font-medium text-slate-500">Loading schedule...</span>
              </div>
            )}
            <FullCalendar
              ref={calendarRef}
              plugins={CALENDAR_PLUGINS}
              initialView={activeView}
              headerToolbar={false}
              events={fullCalendarEvents}
              editable
              selectable
              dayMaxEvents={3}
              height={
                activeView === 'timeGridWeek' || activeView === 'timeGridDay' ? 680 : 'auto'
              }
              datesSet={handleDatesSet}
              dateClick={handleDateClick}
              eventClick={handleEventClick}
              eventDrop={handleEventDrop}
              eventResize={handleEventResize}
              eventContent={renderEventContent}
              noEventsContent="No events scheduled for this period."
            />
          </div>
        </div>

        <div className="space-y-4 min-w-0">
          <UpcomingEventsWidget events={filteredEvents} loading={loading} />

          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              Color Key
            </h3>
            <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
              {Object.entries(EVENT_TYPE_STYLES).map(([key, style]) => (
                <div key={key} className="flex items-center gap-1.5 min-w-0">
                  <span className={`h-2.5 w-2.5 rounded-sm shrink-0 ${style.dotClass}`} />
                  <span className="truncate">{style.label}</span>
                </div>
              ))}
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="h-2.5 w-2.5 rounded-sm shrink-0 bg-rose-700" />
                <span className="truncate">Overdue task</span>
              </div>
            </div>
            <p className="pt-1 text-[11px] text-slate-500">
              Dashed borders denote linked tasks and milestones. Drag events to reschedule or resize duration.
            </p>
          </div>
        </div>
      </div>

      <EventModal
        open={eventModalOpen}
        title="Create Event"
        subtitle="Add a scheduled item to your TeamFlow calendar."
        onClose={() => setEventModalOpen(false)}
      >
        <EventForm
          defaultStart={selectedStart}
          defaultEnd={selectedEnd}
          defaultVisibility={meta.defaultVisibility}
          employees={employees}
          teams={teams}
          projects={projects}
          actorId={actorId}
          submitting={submitting}
          onSubmit={handleCreateEvent}
          onCancel={() => setEventModalOpen(false)}
        />
      </EventModal>

      <EventModal
        open={meetingModalOpen}
        title="Schedule Meeting"
        subtitle="Invite members or an entire team with agenda and optional reminders."
        onClose={() => setMeetingModalOpen(false)}
      >
        <MeetingForm
          defaultStart={selectedStart}
          employees={employees}
          teams={teams}
          projects={projects}
          actorId={actorId}
          submitting={submitting}
          onSubmit={handleCreateMeeting}
          onCancel={() => setMeetingModalOpen(false)}
        />
      </EventModal>
    </div>
  );
}
