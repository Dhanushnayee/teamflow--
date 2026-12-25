import { useEffect, useState } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import { sanitizePlainTextClient } from '../../utils/meetingHelpers.js';

const SECTIONS = [
  { key: 'summary', label: '1. Meeting Summary', placeholder: 'High-level recap of what was achieved...' },
  { key: 'discussion_points', label: '2. Discussion Points', placeholder: 'Key topics discussed, questions raised, and context...' },
  { key: 'decisions_summary', label: '3. Decisions Made', placeholder: 'Summary of decisions reached during the session...' },
  { key: 'action_items_summary', label: '4. Action Items', placeholder: 'Follow-ups and ownership summary...' },
  { key: 'risks_and_blockers', label: '5. Risks and Blockers', placeholder: 'Open impediments, dependencies, or schedule risks...' },
  { key: 'next_steps', label: '6. Next Steps', placeholder: 'Immediate milestones and next meeting focus...' },
];

export default function MeetingMinutesEditor({
  minutes,
  onSaveDraft,
  onPublish,
  saving = false,
}) {
  const [form, setForm] = useState({
    summary: '',
    discussion_points: '',
    decisions_summary: '',
    action_items_summary: '',
    risks_and_blockers: '',
    next_steps: '',
  });
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    setForm({
      summary: minutes?.summary || '',
      discussion_points: minutes?.discussion_points || '',
      decisions_summary: minutes?.decisions_summary || '',
      action_items_summary: minutes?.action_items_summary || '',
      risks_and_blockers: minutes?.risks_and_blockers || '',
      next_steps: minutes?.next_steps || '',
    });
  }, [minutes?.id, minutes?.updated_at]);

  function sanitizePayload() {
    const out = {};
    for (const s of SECTIONS) {
      out[s.key] = sanitizePlainTextClient(form[s.key]);
    }
    return out;
  }

  async function handleSave(e) {
    e.preventDefault();
    setFeedback('');
    try {
      await onSaveDraft?.(sanitizePayload());
      setFeedback('Draft saved safely.');
    } catch (err) {
      setFeedback(err?.response?.data?.message || 'Could not save minutes.');
    }
  }

  async function handlePublish() {
    setFeedback('');
    try {
      await onPublish?.(sanitizePayload());
      setFeedback('Minutes published and participants notified.');
    } catch (err) {
      setFeedback(err?.response?.data?.message || 'Could not publish minutes.');
    }
  }

  const isPublished = minutes?.status === 'PUBLISHED';

  return (
    <form onSubmit={handleSave} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Structured Meeting Minutes</h2>
          <p className="text-[11px] text-slate-500">
            Plain-text sanitized editor — HTML tags and scripts are stripped automatically on save.
          </p>
        </div>
        <span
          className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${
            isPublished
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-amber-200 bg-amber-50 text-amber-700'
          }`}
        >
          {minutes?.status || 'NEW DRAFT'}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4">
        {SECTIONS.map((sec) => (
          <div key={sec.key}>
            <label
              htmlFor={`minutes-${sec.key}`}
              className="mb-1 block text-xs font-semibold text-slate-800"
            >
              {sec.label}
            </label>
            <textarea
              id={`minutes-${sec.key}`}
              rows={3}
              value={form[sec.key]}
              onChange={(e) => setForm((prev) => ({ ...prev, [sec.key]: e.target.value }))}
              placeholder={sec.placeholder}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>
        ))}
      </div>

      {feedback && (
        <p className="text-xs font-medium text-emerald-600">{feedback}</p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
        >
          <Save className="h-3.5 w-3.5" aria-hidden="true" />
          Save Draft
        </button>
        {onPublish && (
          <button
            type="button"
            disabled={saving}
            onClick={handlePublish}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {isPublished ? 'Republish Updates' : 'Publish Minutes'}
          </button>
        )}
      </div>
    </form>
  );
}
