import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  extractApiErrorMessage,
  listOrganizationEmployees,
} from '../../services/organizationService.js';
import { getCalendarEvent } from '../../services/calendarService.js';
import {
  addAgendaItem,
  deleteAgendaItem,
  listAgenda,
  updateAgendaItem,
} from '../../services/meetingService.js';
import { DEMO_ACTOR_ID } from '../../utils/taskHelpers.js';
import MeetingAgendaBuilder from '../../components/meetings/MeetingAgendaBuilder.jsx';

export default function MeetingAgendaPage() {
  const { meetingId } = useParams();
  const { activeOrgId, showToast } = useOrganization();
  const [meeting, setMeeting] = useState(null);
  const [agenda, setAgenda] = useState({
    results: [],
    total_duration_minutes: 0,
    meeting_duration_minutes: 0,
    exceeds_meeting_duration: false,
  });
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      try {
        const [evRes, agRes] = await Promise.all([
          getCalendarEvent(meetingId, DEMO_ACTOR_ID, signal),
          listAgenda(meetingId, signal),
        ]);
        setMeeting(evRes);
        setAgenda(agRes);
      } catch (err) {
        if (err?.name !== 'CanceledError' && err?.name !== 'AbortError') {
          setError(extractApiErrorMessage(err, 'Unable to load meeting agenda.'));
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

  useEffect(() => {
    if (!activeOrgId) return;
    listOrganizationEmployees(activeOrgId, { page_size: 100 })
      .then((res) => setMembers(res?.results || []))
      .catch(() => {});
  }, [activeOrgId]);

  async function handleAdd(payload) {
    await addAgendaItem(meetingId, payload);
    showToast('Agenda item added.');
    await load();
  }

  async function handleUpdate(itemId, payload) {
    await updateAgendaItem(itemId, payload);
    await load();
  }

  async function handleDelete(itemId) {
    await deleteAgendaItem(itemId);
    showToast('Agenda item removed.');
    await load();
  }

  async function handleReorder(a, b, idxA, idxB) {
    await Promise.all([
      updateAgendaItem(a.id, { position: idxB }),
      updateAgendaItem(b.id, { position: idxA }),
    ]);
    await load();
  }

  return (
    <div className="mx-auto max-w-[1100px] space-y-4">
      <div className="space-y-1">
        <Link
          to={`/meetings/${meetingId}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to {meeting?.title || 'Meeting'}
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Meeting Agenda Builder
        </h1>
        <p className="text-sm text-slate-500">
          Plan discussion topics, assign presenters, reorder sequence, and monitor total duration.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-64 animate-pulse rounded-xl bg-slate-200/60" />
      ) : (
        <MeetingAgendaBuilder
          items={agenda.results || []}
          totalDurationMinutes={agenda.total_duration_minutes || 0}
          meetingDurationMinutes={agenda.meeting_duration_minutes || 0}
          exceedsDuration={Boolean(agenda.exceeds_meeting_duration)}
          members={members}
          onAdd={handleAdd}
          onUpdate={handleUpdate}
          onDelete={handleDelete}
          onReorder={handleReorder}
        />
      )}
    </div>
  );
}
