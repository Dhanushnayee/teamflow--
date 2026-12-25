import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CalendarDays, CheckSquare, Flag, Video } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { listCalendarEvents } from '../../services/calendarService.js';
import {
  EVENT_TYPE_OPTIONS,
  formatEventTimeRange,
  getEventStatusLabel,
  getEventTypeStyle,
} from '../../utils/calendarHelpers.js';

export default function UpcomingEvents() {
  const { activeOrgId } = useOrganization();
  const [events, setEvents] = useState([]);
  const [typeFilter, setTypeFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!activeOrgId) return undefined;
    let active = true;
    const now = new Date();
    const end = new Date(now.getTime() + 90 * 86400000);
    setLoading(true);
    listCalendarEvents({
      organization: activeOrgId,
      start: now.toISOString(),
      end: end.toISOString(),
    })
      .then((data) => {
        if (!active) return;
        setEvents(Array.isArray(data?.results) ? data.results : []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeOrgId]);

  const upcoming = useMemo(() => {
    return events
      .filter((ev) => ev.status !== 'CANCELLED')
      .filter((ev) => (!typeFilter ? true : ev.event_type === typeFilter))
      .sort((a, b) => new Date(a.start_datetime) - new Date(b.start_datetime));
  }, [events, typeFilter]);

  return (
    <div className="mx-auto max-w-[1100px] space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link
            to="/calendar"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Calendar
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Upcoming Events &amp; Deadlines
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Next 90 days across events, meetings, project milestones, and task deadlines.
          </p>
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          aria-label="Filter upcoming by type"
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 self-start sm:self-auto"
        >
          <option value="">All types</option>
          {EVENT_TYPE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 rounded-lg bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : upcoming.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <CalendarDays className="mx-auto h-7 w-7 text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-700">No upcoming items found.</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {upcoming.map((ev) => {
              const style = getEventTypeStyle(ev.event_type);
              const href =
                ev.source_type === 'TASK' || ev.source_type === 'MILESTONE'
                  ? ev.link_url
                  : `/calendar/events/${ev.id}`;
              const Icon =
                ev.source_type === 'TASK'
                  ? CheckSquare
                  : ev.source_type === 'MILESTONE'
                    ? Flag
                    : ev.event_type === 'MEETING'
                      ? Video
                      : CalendarDays;
              return (
                <li key={ev.occurrence_id || ev.id}>
                  <Link
                    to={href}
                    className="flex flex-col gap-1 px-5 py-3.5 hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`mt-1.5 h-2.5 w-2.5 rounded-full shrink-0 ${
                          ev.is_overdue ? 'bg-rose-600' : style.dotClass
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 text-sm font-medium text-slate-900 truncate">
                          <Icon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="truncate">{ev.title}</span>
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {style.label} · {getEventStatusLabel(ev.status)}
                          {ev.location ? ` · ${ev.location}` : ''}
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-medium text-slate-600 tabular-nums whitespace-nowrap pl-5 sm:pl-0">
                      {formatEventTimeRange(ev.start_datetime, ev.end_datetime, ev.all_day)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
