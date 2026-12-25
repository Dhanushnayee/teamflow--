import { Link } from 'react-router-dom';
import { CalendarDays } from 'lucide-react';
import { formatEventTimeRange } from '../../utils/calendarHelpers.js';

export default function MeetingCalendar({ meetings = [] }) {
  const grouped = new Map();
  for (const m of meetings) {
    const dayKey = String(m.start_datetime || '').slice(0, 10) || 'Unscheduled';
    if (!grouped.has(dayKey)) grouped.set(dayKey, []);
    grouped.get(dayKey).push(m);
  }
  const days = Array.from(grouped.entries()).sort(([a], [b]) => a.localeCompare(b));

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <CalendarDays className="h-4 w-4 text-blue-600" aria-hidden="true" />
          Upcoming Schedule
        </h2>
        <Link to="/calendar" className="text-xs font-medium text-blue-600 hover:underline">
          Open Full Calendar
        </Link>
      </div>

      {days.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-500">No meetings scheduled.</p>
      ) : (
        <div className="space-y-4">
          {days.map(([day, items]) => (
            <div key={day} className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 tabular-nums">
                {day}
              </h3>
              <div className="space-y-1.5">
                {items.map((m) => (
                  <Link
                    key={m.id}
                    to={`/meetings/${m.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs hover:border-blue-300 hover:bg-blue-50/40"
                  >
                    <span className="font-semibold text-slate-900">{m.title}</span>
                    <span className="text-slate-500 tabular-nums">
                      {formatEventTimeRange(m.start_datetime, m.end_datetime, m.all_day)}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
