import {
  DATE_FORMAT_OPTIONS,
  TIME_FORMAT_OPTIONS,
  formatDateWithPrefs,
  formatTimeWithPrefs,
} from '../../utils/preferencesHelpers.js';

export default function DateFormatSelector({
  dateFormat = 'YYYY-MM-DD',
  timeFormat = '24h',
  timezone = 'UTC',
  onDateFormatChange,
  onTimeFormatChange,
  disabled = false,
  showTimeFormat = true,
}) {
  const sampleDate = new Date('2026-12-24T14:30:00Z');

  return (
    <div className="space-y-4">
      <div className={`grid gap-4 ${showTimeFormat ? 'sm:grid-cols-2' : ''}`}>
        <div className="space-y-1.5">
          <label htmlFor="date-format-select" className="block text-sm font-medium text-slate-700">
            Date Format
          </label>
          <select
            id="date-format-select"
            value={dateFormat}
            disabled={disabled}
            onChange={(event) => onDateFormatChange(event.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-50"
          >
            {DATE_FORMAT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label} ({opt.example})
              </option>
            ))}
          </select>
        </div>

        {showTimeFormat ? (
          <div className="space-y-1.5">
            <label htmlFor="time-format-select" className="block text-sm font-medium text-slate-700">
              Time Format
            </label>
            <select
              id="time-format-select"
              value={timeFormat}
              disabled={disabled}
              onChange={(event) => onTimeFormatChange(event.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-50"
            >
              {TIME_FORMAT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label} ({opt.example})
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>

      <div className="rounded-lg border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-600">
        <span className="font-medium text-slate-700">Live preview: </span>
        <span className="tabular-nums">
          {formatDateWithPrefs(sampleDate, { date_format: dateFormat, timezone })}
          {showTimeFormat ? (
            <> · {formatTimeWithPrefs(sampleDate, { time_format: timeFormat, timezone })}</>
          ) : null}
        </span>
      </div>
    </div>
  );
}
