import { Bell } from 'lucide-react';
import { REMINDER_TYPE_OPTIONS } from '../../utils/calendarHelpers.js';

export default function ReminderSelector({
  reminderType = '',
  customRemindAt = '',
  onChange,
}) {
  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      <div>
        <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-700">
          <Bell className="h-3.5 w-3.5 text-slate-400" />
          Reminder
        </label>
        <select
          value={reminderType}
          onChange={(e) => onChange({ reminder_type: e.target.value, custom_remind_at: customRemindAt })}
          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
        >
          {REMINDER_TYPE_OPTIONS.map((opt) => (
            <option key={opt.value || 'none'} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {reminderType === 'CUSTOM' && (
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Custom reminder date &amp; time
          </label>
          <input
            type="datetime-local"
            value={customRemindAt}
            onChange={(e) => onChange({ reminder_type: reminderType, custom_remind_at: e.target.value })}
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
          />
        </div>
      )}
    </div>
  );
}
