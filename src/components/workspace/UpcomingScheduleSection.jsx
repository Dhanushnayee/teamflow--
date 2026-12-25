import { memo } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  CalendarDays,
  CheckSquare,
  ExternalLink,
  Flag,
  Video,
} from 'lucide-react';
import {
  formatEventTimeRange,
  getEventTypeStyle,
} from '../../utils/calendarHelpers.js';
import { formatShortDate } from '../../utils/projectHelpers.js';

function UpcomingScheduleSection({ events = [], reminders = [], loading, compact }) {
  const activeEvents = events
    .filter((ev) => ev.status !== 'CANCELLED')
    .sort((a, b) => new Date(a.start_datetime) - new Date(b.start_datetime))
    .slice(0, 7);

  const activeReminders = reminders
    .filter((r) => r.status !== 'DISMISSED' && r.status !== 'SENT')
    .sort((a, b) => new Date(a.remind_at || a.trigger_at || 0) - new Date(b.remind_at || b.trigger_at || 0))
    .slice(0, 4);

  return (
    <section
      aria-label="Upcoming schedule"
      className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-blue-600 shrink-0 dark:text-blue-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Upcoming Schedule
          </h2>
        </div>
        <Link
          to="/calendar"
          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
        >
          Calendar
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>

      <div className={compact ? 'p-4 space-y-3' : 'p-5 space-y-4'}>
        {loading ? (
          <div className="space-y-2.5">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-12 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800"
              />
            ))}
          </div>
        ) : activeEvents.length === 0 && activeReminders.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center dark:border-slate-700">
            <CalendarDays
              className="mx-auto h-6 w-6 text-slate-300 dark:text-slate-600"
              aria-hidden="true"
            />
            <p className="mt-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              No upcoming events or deadlines
            </p>
            <Link
              to="/calendar/my-calendar"
              className="mt-2 inline-block text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
            >
              Schedule an event
            </Link>
          </div>
        ) : (
          <>
            {activeEvents.length > 0 ? (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeEvents.map((ev) => {
                  const style = getEventTypeStyle(ev.event_type);
                  const isMeeting = ev.event_type === 'MEETING';
                  const isTask = ev.source_type === 'TASK' || ev.event_type === 'TASK_DEADLINE';
                  const isMilestone = ev.source_type === 'MILESTONE' || ev.event_type === 'PROJECT_MILESTONE';
                  const href =
                    ev.source_type === 'TASK' && ev.source_id
                      ? `/tasks/${ev.source_id}`
                      : ev.source_type === 'MILESTONE' && ev.project_id
                        ? `/projects/${ev.project_id}/milestones`
                        : isMeeting && ev.id
                          ? `/meetings/${ev.id}`
                          : `/calendar/events/${ev.id}`;
                  const Icon = isMeeting ? Video : isMilestone ? Flag : isTask ? CheckSquare : CalendarDays;

                  return (
                    <li key={`${ev.source_type || 'ev'}-${ev.id}`} className="py-2.5 first:pt-0 last:pb-0">
                      <Link
                        to={href}
                        className="group flex items-start gap-3 rounded-lg p-1.5 -mx-1.5 hover:bg-slate-50 transition-colors dark:hover:bg-slate-800/50"
                      >
                        <span
                          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          style={style?.color ? { borderColor: `${style.color}40`, color: style.color } : undefined}
                        >
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-slate-900 group-hover:text-blue-600 dark:text-white dark:group-hover:text-blue-400">
                            {ev.title}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                            {ev.start_datetime ? formatEventTimeRange(ev) : 'Scheduled'}
                          </p>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : null}

            {activeReminders.length > 0 ? (
              <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  <Bell className="h-3 w-3" aria-hidden="true" />
                  Reminders
                </p>
                <ul className="space-y-1.5">
                  {activeReminders.map((rem) => (
                    <li
                      key={rem.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-amber-50/70 px-3 py-2 text-xs dark:bg-amber-500/10"
                    >
                      <span className="truncate font-medium text-amber-900 dark:text-amber-200">
                        {rem.event_title || rem.title || rem.message || 'Reminder'}
                      </span>
                      <span className="shrink-0 text-[11px] text-amber-700 tabular-nums dark:text-amber-300">
                        {rem.remind_at || rem.trigger_at
                          ? formatShortDate(String(rem.remind_at || rem.trigger_at).slice(0, 10))
                          : `${rem.minutes_before || 15}m before`}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}

export default memo(UpcomingScheduleSection);
