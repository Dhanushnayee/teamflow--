import { useMemo } from 'react';
import { getAvailableTimezones } from '../../utils/preferencesHelpers.js';

export default function TimezoneSelector({
  value = 'UTC',
  onChange,
  disabled = false,
  id = 'timezone-selector',
}) {
  const timezones = useMemo(() => getAvailableTimezones(), []);

  return (
    <select
      id={id}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-50"
    >
      {timezones.map((tz) => (
        <option key={tz} value={tz}>
          {tz.replace(/_/g, ' ')}
        </option>
      ))}
    </select>
  );
}
