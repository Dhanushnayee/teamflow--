import { useState } from 'react';
import { Pause, Play, Repeat, XCircle } from 'lucide-react';
import {
  createTaskRecurrence,
  setRecurrenceAction,
} from '../../services/taskAutomationService.js';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import {
  RECURRENCE_FREQUENCY_OPTIONS,
  WEEKDAY_OPTIONS,
  formatRecurrenceSummary,
} from '../../utils/taskAutomationHelpers.js';

export default function RecurrenceSettings({
  task,
  recurrence = null,
  actorId,
  onChange,
  onToast,
}) {
  const [frequency, setFrequency] = useState('weekly');
  const [interval, setIntervalValue] = useState(1);
  const [weekdays, setWeekdays] = useState(['mon']);
  const [monthlyDay, setMonthlyDay] = useState(1);
  const [startDate, setStartDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState('');
  const [neverEnds, setNeverEnds] = useState(true);
  const [timezone, setTimezone] = useState('UTC');
  const [busy, setBusy] = useState(false);

  function toggleWeekday(day) {
    setWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()
    );
  }

  async function handleCreate(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await createTaskRecurrence(
        {
          template_task: task.id,
          frequency,
          interval: Math.max(1, Number(interval) || 1),
          weekdays: frequency === 'weekly' ? weekdays : [],
          monthly_day: frequency === 'monthly' ? Number(monthlyDay) || 1 : null,
          timezone,
          start_date: startDate,
          end_date: neverEnds ? null : endDate || null,
          never_ends: neverEnds,
        },
        actorId
      );
      onToast?.('Recurrence schedule created.');
      await onChange?.();
    } catch (err) {
      onToast?.(extractApiErrorMessage(err, 'Failed to set recurrence.'), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleAction(action) {
    if (!recurrence) return;
    setBusy(true);
    try {
      await setRecurrenceAction(recurrence.id, action, actorId);
      const labels = { pause: 'paused', resume: 'resumed', cancel: 'cancelled' };
      onToast?.(`Recurrence ${labels[action] || 'updated'}.`);
      await onChange?.();
    } catch (err) {
      onToast?.(extractApiErrorMessage(err, 'Failed to update recurrence.'), 'error');
    } finally {
      setBusy(false);
    }
  }

  if (recurrence) {
    const statusColor =
      recurrence.status === 'active'
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : recurrence.status === 'paused'
          ? 'bg-amber-50 text-amber-700 border-amber-200'
          : 'bg-slate-100 text-slate-600 border-slate-200';

    return (
      <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
            <Repeat className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
            {formatRecurrenceSummary(recurrence)}
          </span>
          <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${statusColor}`}>
            {recurrence.status}
          </span>
        </div>

        <dl className="space-y-1 text-[11px] text-slate-600">
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">Next occurrence</dt>
            <dd className="font-medium text-slate-800 tabular-nums">
              {recurrence.next_run_date || '—'}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">Window</dt>
            <dd className="font-medium text-slate-800 tabular-nums">
              {recurrence.start_date} → {recurrence.never_ends ? 'No end' : recurrence.end_date || '—'}
            </dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-slate-500">Timezone</dt>
            <dd className="font-medium text-slate-800">{recurrence.timezone}</dd>
          </div>
        </dl>

        {recurrence.status !== 'cancelled' && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {recurrence.status === 'active' ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleAction('pause')}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-white px-2.5 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-50 cursor-pointer"
              >
                <Pause className="h-3 w-3" aria-hidden="true" />
                Pause
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleAction('resume')}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 cursor-pointer"
              >
                <Play className="h-3 w-3" aria-hidden="true" />
                Resume
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => handleAction('cancel')}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
            >
              <XCircle className="h-3 w-3" aria-hidden="true" />
              Cancel Series
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={handleCreate} className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[11px] font-medium text-slate-600">Frequency</label>
          <select
            value={frequency}
            onChange={(e) => setFrequency(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
          >
            {RECURRENCE_FREQUENCY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600">Interval</label>
          <input
            type="number"
            min="1"
            value={interval}
            onChange={(e) => setIntervalValue(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
          />
        </div>
      </div>

      {frequency === 'weekly' && (
        <div>
          <span className="block text-[11px] font-medium text-slate-600 mb-1">
            Repeat on
          </span>
          <div className="flex flex-wrap gap-1">
            {WEEKDAY_OPTIONS.map((day) => {
              const active = weekdays.includes(day.value);
              return (
                <button
                  key={day.value}
                  type="button"
                  onClick={() => toggleWeekday(day.value)}
                  className={`rounded border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                    active
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {day.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {frequency === 'monthly' && (
        <div>
          <label className="block text-[11px] font-medium text-slate-600">
            Day of month (1–28)
          </label>
          <input
            type="number"
            min="1"
            max="28"
            value={monthlyDay}
            onChange={(e) => setMonthlyDay(e.target.value)}
            className="mt-1 w-24 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="block text-[11px] font-medium text-slate-600">Start date</label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600">Timezone</label>
          <input
            type="text"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="space-y-2">
        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={neverEnds}
            onChange={(e) => setNeverEnds(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
          />
          Never ends
        </label>
        {!neverEnds && (
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
          />
        )}
      </div>

      <button
        type="submit"
        disabled={busy}
        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
      >
        <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
        {busy ? 'Scheduling...' : 'Enable Recurrence'}
      </button>
    </form>
  );
}
