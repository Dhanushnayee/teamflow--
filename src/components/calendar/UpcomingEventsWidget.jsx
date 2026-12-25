import { Link } from 'react-router-dom';
import { CalendarDays, CheckSquare, Flag, Video } from 'lucide-react';
import { formatEventTimeRange, getEventTypeStyle } from '../../utils/calendarHelpers.js';

export default function UpcomingEventsWidget({ events = [], loading = false, title = 'Upcoming Schedule' }) {
  const now = new Date();
  const upcoming = events
    .filter((ev) => ev.status !== 'CANCELLED' && new Date(ev.end_datetime) >= now)
    .sort((a, b) => new Date(a.start_datetime) - new Date(b.start_datetime))
    .slice(0, 6);

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">{title}</h3>
        <Link
          to="/calendar/upcoming"
          className="text-xs font-medium text-blue-700 hover:text-blue-800 whitespace-nowrap"
        >
          View all
        </Link>
      </div>

      {loading ? (
        <div className="space-y-2.5 p-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-10 rounded-lg bg-slate-100 animate-pulse" />
          ))}
        </div>
      ) : upcoming.length === 0 ? (
        <div className="px-4 py-6 text-center">
          <CalendarDays className="mx-auto h-6 w-6 text-slate-300" />
          <p className="mt-2 text-xs text-slate-500">No upcoming events or deadlines in range.</p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {upcoming.map((ev) => {
            const style = getEventTypeStyle(ev.event_type);
            const target =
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
                  to={target}
                  className="flex items-start gap-2.5 px-4 py-2.5 hover:bg-slate-50 transition-colors"
                >
                  <span className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${ev.is_overdue ? 'bg-rose-600' : style.dotClass}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-slate-900 truncate flex items-center gap-1.5">
                      <Icon className="h-3 w-3 shrink-0 text-slate-400" />
                      <span className="truncate">{ev.title}</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums truncate">
                      {formatEventTimeRange(ev.start_datetime, ev.end_datetime, ev.all_day)}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
