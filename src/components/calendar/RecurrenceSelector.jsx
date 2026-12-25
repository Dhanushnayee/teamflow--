import { Repeat } from 'lucide-react';
import {
  RECURRENCE_FREQUENCY_OPTIONS,
  WEEKDAY_OPTIONS,
  formatRecurrenceSummary,
} from '../../utils/calendarHelpers.js';

export default function RecurrenceSelector({ value, onChange }) {
  const rule = value || {
    frequency: 'NONE',
    interval: 1,
    weekdays: [],
    end_date: '',
    occurrence_limit: '',
  };

  const update = (patch) => {
    onChange({ ...rule, ...patch });
  };

  const toggleWeekday = (day) => {
    const current = Array.isArray(rule.weekdays) ? rule.weekdays : [];
    const next = current.includes(day)
      ? current.filter((d) => d !== day)
      : [...current, day].sort((a, b) => a - b);
    update({ weekdays: next });
  };

  const showDetails = rule.frequency && rule.frequency !== 'NONE';
  const showWeekdays = rule.frequency === 'WEEKLY' || rule.frequency === 'CUSTOM';

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
          <Repeat className="h-3.5 w-3.5 text-slate-400" />
          Recurrence
        </label>
        {showDetails && (
          <span className="text-[11px] font-medium text-slate-500">
            {formatRecurrenceSummary(rule)}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <select
          value={rule.frequency || 'NONE'}
          onChange={(e) => update({ frequency: e.target.value })}
          aria-label="Recurrence frequency"
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
        >
          {RECURRENCE_FREQUENCY_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        {showDetails && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-600 whitespace-nowrap">Every</span>
            <input
              type="number"
              min={1}
              max={52}
              value={rule.interval || 1}
              onChange={(e) => update({ interval: Math.max(1, Number(e.target.value) || 1) })}
              aria-label="Recurrence interval"
              className="w-20 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 tabular-nums focus:border-slate-400 focus:outline-none"
            />
            <span className="text-xs text-slate-600">
              {rule.frequency === 'DAILY'
                ? 'day(s)'
                : rule.frequency === 'WEEKLY'
                  ? 'week(s)'
                  : rule.frequency === 'MONTHLY'
                    ? 'month(s)'
                    : rule.frequency === 'YEARLY'
                      ? 'year(s)'
                      : 'period(s)'}
            </span>
          </div>
        )}
      </div>

      {showWeekdays && (
        <div>
          <span className="mb-1.5 block text-[11px] font-medium text-slate-600">Repeat on</span>
          <div className="flex flex-wrap gap-1.5">
            {WEEKDAY_OPTIONS.map((wd) => {
              const active = Array.isArray(rule.weekdays) && rule.weekdays.includes(wd.value);
              return (
                <button
                  key={wd.value}
                  type="button"
                  onClick={() => toggleWeekday(wd.value)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {wd.short}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {showDetails && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">
              End date (optional)
            </label>
            <input
              type="date"
              value={rule.end_date || ''}
              onChange={(e) => update({ end_date: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">
              Max occurrences (optional)
            </label>
            <input
              type="number"
              min={1}
              max={120}
              placeholder="e.g. 10"
              value={rule.occurrence_limit || ''}
              onChange={(e) =>
                update({ occurrence_limit: e.target.value ? Number(e.target.value) : '' })
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 tabular-nums focus:border-slate-400 focus:outline-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}
