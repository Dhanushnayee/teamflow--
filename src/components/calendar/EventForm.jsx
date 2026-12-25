import { useState } from 'react';
import { Copy } from 'lucide-react';
import {
  EVENT_STATUS_OPTIONS,
  EVENT_TYPE_OPTIONS,
  EVENT_VISIBILITY_OPTIONS,
  fromDateTimeLocalValue,
  getLocalTimezone,
  isSafeMeetingUrl,
  toDateTimeLocalValue,
  validateEventDates,
} from '../../utils/calendarHelpers.js';
import ParticipantSelector from './ParticipantSelector.jsx';
import RecurrenceSelector from './RecurrenceSelector.jsx';
import ReminderSelector from './ReminderSelector.jsx';

export default function EventForm({
  initialEvent = null,
  defaultStart = '',
  defaultEnd = '',
  defaultVisibility = 'PERSONAL',
  occurrenceDate = null,
  employees = [],
  teams = [],
  projects = [],
  actorId = 1,
  submitting = false,
  onSubmit,
  onCancel,
  onDuplicate = null,
}) {
  const isEditing = Boolean(initialEvent?.id);
  const isRecurring = Boolean(
    initialEvent?.recurrence_rule && initialEvent.recurrence_rule.frequency !== 'NONE'
  );

  const now = new Date();
  const oneHourLater = new Date(now.getTime() + 60 * 60000);
  const startDefault =
    toDateTimeLocalValue(initialEvent?.start_datetime || defaultStart) ||
    toDateTimeLocalValue(now.toISOString());
  const endDefault =
    toDateTimeLocalValue(initialEvent?.end_datetime || defaultEnd) ||
    toDateTimeLocalValue(oneHourLater.toISOString());

  const [form, setForm] = useState({
    title: initialEvent?.title || '',
    description: initialEvent?.description || '',
    event_type: initialEvent?.event_type || 'PERSONAL',
    status: initialEvent?.status || 'SCHEDULED',
    visibility: initialEvent?.visibility || defaultVisibility,
    start_datetime: startDefault,
    end_datetime: endDefault,
    all_day: Boolean(initialEvent?.all_day),
    timezone: initialEvent?.timezone || getLocalTimezone(),
    location: initialEvent?.location || '',
    meeting_link: initialEvent?.meeting_link || '',
    related_project: initialEvent?.related_project || '',
    related_team: initialEvent?.related_team || '',
    participant_ids: [],
    invite_team_id: '',
    reminder_type: '',
    custom_remind_at: '',
    recurrence: initialEvent?.recurrence_rule || {
      frequency: 'NONE',
      interval: 1,
      weekdays: [],
      end_date: '',
      occurrence_limit: '',
    },
    edit_scope: occurrenceDate ? 'this' : 'all',
  });
  const [error, setError] = useState('');

  const update = (patch) => {
    setForm((prev) => ({ ...prev, ...patch }));
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setError('Event title is required.');
      return;
    }
    const dateErr = validateEventDates(form.start_datetime, form.end_datetime);
    if (dateErr) {
      setError(dateErr);
      return;
    }
    if (!isSafeMeetingUrl(form.meeting_link)) {
      setError('Meeting link must start with http:// or https://.');
      return;
    }

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      event_type: form.event_type,
      status: form.status,
      visibility: form.visibility,
      start_datetime: fromDateTimeLocalValue(form.start_datetime),
      end_datetime: fromDateTimeLocalValue(form.end_datetime),
      all_day: form.all_day,
      timezone: form.timezone || 'UTC',
      location: form.location.trim(),
      meeting_link: form.meeting_link.trim(),
      related_project: form.related_project ? Number(form.related_project) : null,
      related_team: form.related_team ? Number(form.related_team) : null,
    };

    if (!isEditing) {
      payload.participant_ids = form.participant_ids;
      if (form.invite_team_id) {
        payload.invite_team_id = Number(form.invite_team_id);
      }
      if (form.reminder_type) {
        payload.reminder_type = form.reminder_type;
        if (form.reminder_type === 'CUSTOM' && form.custom_remind_at) {
          payload.custom_remind_at = fromDateTimeLocalValue(form.custom_remind_at);
        }
      }
      if (form.recurrence?.frequency && form.recurrence.frequency !== 'NONE') {
        payload.recurrence = {
          frequency: form.recurrence.frequency,
          interval: Number(form.recurrence.interval) || 1,
          weekdays: form.recurrence.weekdays || [],
          end_date: form.recurrence.end_date || null,
          occurrence_limit: form.recurrence.occurrence_limit
            ? Number(form.recurrence.occurrence_limit)
            : null,
        };
      }
    } else if (isRecurring && occurrenceDate) {
      payload.edit_scope = form.edit_scope;
      payload.occurrence_date = occurrenceDate;
    }

    try {
      await onSubmit(payload);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Unable to save event.');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {error}
        </div>
      )}

      {isEditing && isRecurring && occurrenceDate && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900 space-y-1.5">
          <p className="font-medium">This is a recurring event ({occurrenceDate}). Apply changes to:</p>
          <div className="flex flex-wrap gap-3">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                name="edit_scope"
                value="this"
                checked={form.edit_scope === 'this'}
                onChange={() => update({ edit_scope: 'this' })}
              />
              This occurrence only
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                name="edit_scope"
                value="following"
                checked={form.edit_scope === 'following'}
                onChange={() => update({ edit_scope: 'following' })}
              />
              This and following
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                name="edit_scope"
                value="all"
                checked={form.edit_scope === 'all'}
                onChange={() => update({ edit_scope: 'all' })}
              />
              Entire series
            </label>
          </div>
        </div>
      )}

      <div>
        <label className="mb-1 block text-xs font-medium text-slate-700">Event title *</label>
        <input
          type="text"
          required
          value={form.title}
          onChange={(e) => update({ title: e.target.value })}
          placeholder="e.g. Sprint Planning Session"
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">Type</label>
          <select
            value={form.event_type}
            onChange={(e) => update({ event_type: e.target.value })}
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
          >
            {EVENT_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">Visibility</label>
          <select
            value={form.visibility}
            onChange={(e) => update({ visibility: e.target.value })}
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
          >
            {EVENT_VISIBILITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">Status</label>
          <select
            value={form.status}
            onChange={(e) => update({ status: e.target.value })}
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
          >
            {EVENT_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">Start date &amp; time *</label>
          <input
            type="datetime-local"
            required
            value={form.start_datetime}
            onChange={(e) => update({ start_datetime: e.target.value })}
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 tabular-nums focus:border-slate-400 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">End date &amp; time *</label>
          <input
            type="datetime-local"
            required
            value={form.end_datetime}
            onChange={(e) => update({ end_datetime: e.target.value })}
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 tabular-nums focus:border-slate-400 focus:outline-none"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={form.all_day}
            onChange={(e) => update({ all_day: e.target.checked })}
            className="h-3.5 w-3.5 rounded border-slate-300 text-slate-900"
          />
          All-day event
        </label>
        <span className="text-[11px] text-slate-500">Timezone: {form.timezone}</span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">Location</label>
          <input
            type="text"
            value={form.location}
            onChange={(e) => update({ location: e.target.value })}
            placeholder="Room or office location"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Online meeting link (existing URL)
          </label>
          <input
            type="url"
            value={form.meeting_link}
            onChange={(e) => update({ meeting_link: e.target.value })}
            placeholder="https://..."
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">Related team</label>
          <select
            value={form.related_team}
            onChange={(e) => update({ related_team: e.target.value })}
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
          >
            <option value="">None</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">Related project</label>
          <select
            value={form.related_project}
            onChange={(e) => update({ related_project: e.target.value })}
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
          >
            <option value="">None</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-slate-700">Description</label>
        <textarea
          rows={3}
          value={form.description}
          onChange={(e) => update({ description: e.target.value })}
          placeholder="Add notes, context, or preparation instructions..."
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
        />
      </div>

      {!isEditing && (
        <>
          <RecurrenceSelector
            value={form.recurrence}
            onChange={(recurrence) => update({ recurrence })}
          />
          <ReminderSelector
            reminderType={form.reminder_type}
            customRemindAt={form.custom_remind_at}
            onChange={(patch) => update(patch)}
          />
          <ParticipantSelector
            employees={employees}
            teams={teams}
            selectedIds={form.participant_ids}
            onChange={(participant_ids) => update({ participant_ids })}
            inviteTeamId={form.invite_team_id}
            onTeamChange={(invite_team_id) => update({ invite_team_id })}
            excludeId={actorId}
          />
        </>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
        <div>
          {isEditing && onDuplicate && (
            <button
              type="button"
              onClick={() => onDuplicate(form)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
              Duplicate
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Saving...' : isEditing ? 'Save changes' : 'Create event'}
          </button>
        </div>
      </div>
    </form>
  );
}
