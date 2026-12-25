import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Paperclip, Save } from 'lucide-react';
import { MEETING_TYPE_OPTIONS } from '../../utils/meetingHelpers.js';

export default function MeetingDetailsPanel({
  meeting,
  metadata,
  members = [],
  files = [],
  onSaveMetadata,
}) {
  const [meetingType, setMeetingType] = useState(metadata?.meeting_type || 'TEAM_MEETING');
  const [organizer, setOrganizer] = useState(metadata?.organizer ? String(metadata.organizer) : '');
  const [selectedFileId, setSelectedFileId] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setFeedback('');
    try {
      const currentIds = (metadata?.attachment_file_ids || []).map(Number);
      const nextIds = selectedFileId
        ? Array.from(new Set([...currentIds, Number(selectedFileId)]))
        : currentIds;
      await onSaveMetadata?.({
        meeting_type: meetingType,
        organizer: organizer ? Number(organizer) : null,
        attachment_file_ids: nextIds,
      });
      setSelectedFileId('');
      setFeedback('Meeting details updated.');
    } catch (err) {
      setFeedback(err?.response?.data?.message || 'Unable to update meeting details.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleSave} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Meeting Classification
        </h2>
        <div>
          <label htmlFor="meeting-type-select" className="mb-1 block text-[11px] font-medium text-slate-600">
            Meeting Type
          </label>
          <select
            id="meeting-type-select"
            value={meetingType}
            onChange={(e) => setMeetingType(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900"
          >
            {MEETING_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="meeting-organizer-select" className="mb-1 block text-[11px] font-medium text-slate-600">
            Organizer
          </label>
          <select
            id="meeting-organizer-select"
            value={organizer}
            onChange={(e) => setOrganizer(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900"
          >
            <option value="">Unassigned</option>
            {members.map((m) => (
              <option key={m.id} value={String(m.id)}>
                {m.full_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="meeting-attach-file" className="mb-1 block text-[11px] font-medium text-slate-600">
            Attach Document (Phase 15 Files)
          </label>
          <select
            id="meeting-attach-file"
            value={selectedFileId}
            onChange={(e) => setSelectedFileId(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900"
          >
            <option value="">Select file to attach...</option>
            {files.map((f) => (
              <option key={f.id} value={String(f.id)}>
                {f.name}
              </option>
            ))}
          </select>
        </div>

        {feedback && <p className="text-[11px] text-emerald-600">{feedback}</p>}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
        >
          <Save className="h-3.5 w-3.5" aria-hidden="true" />
          {saving ? 'Saving...' : 'Save Classification'}
        </button>
      </form>

      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
        <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
          Attached Documents ({(metadata?.attachments || []).length})
        </h2>
        {(metadata?.attachments || []).length === 0 ? (
          <p className="text-xs text-slate-400">No documents linked yet.</p>
        ) : (
          <ul className="space-y-1.5">
            {metadata.attachments.map((file) => (
              <li key={file.id}>
                <Link
                  to={`/files/${file.id}`}
                  className="block truncate rounded-lg border border-slate-100 bg-slate-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:border-blue-300"
                >
                  {file.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      {meeting && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Meeting Workspace
          </h2>
          <div className="grid grid-cols-2 gap-2 text-xs font-medium">
            <Link to={`/meetings/${meeting.id}/agenda`} className="rounded-lg border border-slate-200 px-3 py-2 text-center hover:bg-slate-50">
              Agenda
            </Link>
            <Link to={`/meetings/${meeting.id}/minutes`} className="rounded-lg border border-slate-200 px-3 py-2 text-center hover:bg-slate-50">
              Minutes
            </Link>
            <Link to={`/meetings/${meeting.id}/action-items`} className="rounded-lg border border-slate-200 px-3 py-2 text-center hover:bg-slate-50">
              Action Items
            </Link>
            <Link to={`/meetings/${meeting.id}/attendance`} className="rounded-lg border border-slate-200 px-3 py-2 text-center hover:bg-slate-50">
              Attendance
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
