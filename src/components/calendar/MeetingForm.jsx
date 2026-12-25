import { useState } from 'react';
import {
  fromDateTimeLocalValue,
  getLocalTimezone,
  isSafeMeetingUrl,
  toDateTimeLocalValue,
} from '../../utils/calendarHelpers.js';
import ParticipantSelector from './ParticipantSelector.jsx';
import ReminderSelector from './ReminderSelector.jsx';

const DURATION_OPTIONS = [15, 30, 45, 60, 90, 120];

export default function MeetingForm({
  employees = [],
  teams = [],
  projects = [],
  actorId = 1,
  defaultStart = '',
  submitting = false,
  onSubmit,
  onCancel,
}) {
  const startBase = defaultStart
    ? new Date(defaultStart)
    : new Date(Date.now() + 60 * 60000);
  startBase.setMinutes(Math.ceil(startBase.getMinutes() / 15) * 15, 0, 0);

  const [form, setForm] = useState({
    title: '',
    agenda: '',
    description: '',
    start_datetime: toDateTimeLocalValue(startBase.toISOString()),
    duration_minutes: 30,
    location: '',
    meeting_link: '',
    visibility: 'TEAM',
    related_project: '',
    related_team: '',
    participant_ids: [],
    invite_team_id: '',
    reminder_type: '15_MIN',
    custom_remind_at: '',
  });
  const [error, setError] = useState('');

  const update = (patch) => {
    setForm((prev) => ({ ...prev, ...patch }));
    if (error) setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setError('Meeting title is required.');
      return;
    }
    const startDate = new Date(form.start_datetime);
    if (Number.isNaN(startDate.getTime())) {
      setError('Select a valid start date and time.');
      return;
    }
    if (!isSafeMeetingUrl(form.meeting_link)) {
      setError('Meeting link must start with http:// or https://.');
      return;
    }
    const endDate = new Date(startDate.getTime() + Number(form.duration_minutes) * 60000);

    const payload = {
      title: form.title.trim(),
      agenda: form.agenda.trim(),
      description: form.description.trim(),
      event_type: 'MEETING',
      status: 'SCHEDULED',
      visibility: form.visibility,
      start_datetime: startDate.toISOString(),
      end_datetime: endDate.toISOString(),
      all_day: false,
      timezone: getLocalTimezone(),
      location: form.location.trim(),
      meeting_link: form.meeting_link.trim(),
      related_project: form.related_project ? Number(form.related_project) : null,
      related_team: form.related_team ? Number(form.related_team) : null,
      participant_ids: form.participant_ids,
      invite_team_id: form.invite_team_id ? Number(form.invite_team_id) : null,
    };

    if (form.reminder_type) {
      payload.reminder_type = form.reminder_type;
      if (form.reminder_type === 'CUSTOM' && form.custom_remind_at) {
        payload.custom_remind_at = fromDateTimeLocalValue(form.custom_remind_at);
      }
    }

    try {
      await onSubmit(payload);
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Unable to schedule meeting.');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {error}
        </div>
      )}

      <div>
        <label className="mb-1 block text-xs font-medium text-slate-700">Meeting title *</label>
        <input
          type="text"
          required
          value={form.title}
          onChange={(e) => update({ title: e.target.value })}
          placeholder="e.g. Architecture Design Review"
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-400 focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-slate-700">Date &amp; time *</label>
          <input
            type="datetime-local"
            required
            value={form.start_datetime}
            onChange={(e) => update({ start_datetime: e.target.value })}
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 tabular-nums focus:border-slate-400 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">Duration</label>
          <select
            value={form.duration_minutes}
            onChange={(e) => update({ duration_minutes: Number(e.target.value) })}
            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 tabular-nums focus:border-slate-400 focus:outline-none"
          >
            {DURATION_OPTIONS.map((mins) => (
              <option key={mins} value={mins}>
                {mins >= 60 ? `${mins / 60} hour${mins > 60 ? 's' : ''}` : `${mins} minutes`}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">Location</label>
          <input
            type="text"
            value={form.location}
            onChange={(e) => update({ location: e.target.value })}
            placeholder="Conference room or Remote"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Online meeting URL (paste existing link)
          </label>
          <input
            type="url"
            value={form.meeting_link}
            onChange={(e) => update({ meeting_link: e.target.value })}
            placeholder="https://meet.example.com/room"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Paste an existing video call URL. TeamFlow does not auto-generate conferencing links.
          </p>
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
        <label className="mb-1 block text-xs font-medium text-slate-700">Agenda</label>
        <textarea
          rows={3}
          value={form.agenda}
          onChange={(e) => update({ agenda: e.target.value })}
          placeholder="1. Status updates&#10;2. Decisions required&#10;3. Action items"
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-slate-700">Description</label>
        <textarea
          rows={2}
          value={form.description}
          onChange={(e) => update({ description: e.target.value })}
          placeholder="Additional context for attendees..."
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
        />
      </div>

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

      <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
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
          {submitting ? 'Scheduling...' : 'Schedule meeting'}
        </button>
      </div>
    </form>
  );
}
