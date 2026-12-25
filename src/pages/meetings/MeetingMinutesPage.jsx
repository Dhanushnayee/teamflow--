import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Plus } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import { getCalendarEvent } from '../../services/calendarService.js';
import {
  createMeetingMinutes,
  listMeetingMinutes,
  publishMeetingMinutes,
  updateMeetingMinutes,
} from '../../services/meetingService.js';
import { DEMO_ACTOR_ID } from '../../utils/taskHelpers.js';
import MeetingMinutesEditor from '../../components/meetings/MeetingMinutesEditor.jsx';

export default function MeetingMinutesPage() {
  const { meetingId } = useParams();
  const { showToast } = useOrganization();
  const [meeting, setMeeting] = useState(null);
  const [entries, setEntries] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      try {
        const [evRes, minRes] = await Promise.all([
          getCalendarEvent(meetingId, DEMO_ACTOR_ID, signal),
          listMeetingMinutes(meetingId, signal),
        ]);
        const rows = minRes?.results || [];
        setMeeting(evRes);
        setEntries(rows);
        setSelectedId((prev) =>
          prev && rows.some((r) => r.id === prev) ? prev : rows[0]?.id ?? null
        );
      } catch (err) {
        if (err?.name !== 'CanceledError' && err?.name !== 'AbortError') {
          setError(extractApiErrorMessage(err, 'Unable to load meeting minutes.'));
        }
      } finally {
        setLoading(false);
      }
    },
    [meetingId]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const activeMinutes = entries.find((e) => e.id === selectedId) || null;

  async function handleSaveDraft(payload) {
    setSaving(true);
    try {
      let saved;
      if (activeMinutes) {
        saved = await updateMeetingMinutes(activeMinutes.id, payload);
      } else {
        saved = await createMeetingMinutes(meetingId, payload);
      }
      showToast('Meeting minutes draft saved.');
      await load();
      setSelectedId(saved.id);
    } finally {
      setSaving(false);
    }
  }

  async function handlePublish(payload) {
    setSaving(true);
    try {
      let target = activeMinutes;
      if (target) {
        target = await updateMeetingMinutes(target.id, payload);
      } else {
        target = await createMeetingMinutes(meetingId, payload);
      }
      await publishMeetingMinutes(target.id);
      showToast('Minutes published and participants notified.');
      await load();
      setSelectedId(target.id);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1280px] space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <Link
            to={`/meetings/${meetingId}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to {meeting?.title || 'Meeting'}
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Meeting Minutes
          </h1>
          <p className="text-sm text-slate-500">
            Capture structured notes safely, save drafts, and publish to notify all participants.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setSelectedId('new')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          New Entry
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-72 animate-pulse rounded-xl bg-slate-200/60" />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="rounded-xl border border-slate-200 bg-white p-3 space-y-2 h-fit">
            <h2 className="px-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Minutes History ({entries.length})
            </h2>
            {entries.length === 0 ? (
              <p className="px-2 py-4 text-xs text-slate-400">No saved entries yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {entries.map((entry) => (
                  <li key={entry.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(entry.id)}
                      className={`w-full rounded-lg border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                        selectedId === entry.id
                          ? 'border-blue-300 bg-blue-50/70'
                          : 'border-slate-100 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">Entry #{entry.id}</span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase ${
                            entry.status === 'PUBLISHED'
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {entry.status}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">
                        {entry.summary || 'Untitled draft'}
                      </p>
                      <p className="mt-1 text-[10px] text-slate-400 tabular-nums">
                        {String(entry.updated_at || '').slice(0, 16).replace('T', ' ')}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>

          <MeetingMinutesEditor
            minutes={selectedId === 'new' ? null : activeMinutes}
            saving={saving}
            onSaveDraft={handleSaveDraft}
            onPublish={handlePublish}
          />
        </div>
      )}
    </div>
  );
}
