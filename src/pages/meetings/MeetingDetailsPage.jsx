import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarClock,
  CheckSquare,
  ClipboardList,
  Clock,
  FileText,
  MapPin,
  Users,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  extractApiErrorMessage,
  listOrganizationEmployees,
} from '../../services/organizationService.js';
import { getCalendarEvent } from '../../services/calendarService.js';
import { listFiles } from '../../services/fileService.js';
import {
  getAttendance,
  getMeetingMetadata,
  listActionItems,
  listAgenda,
  listMeetingActivity,
  listMeetingMinutes,
  updateMeetingMetadata,
} from '../../services/meetingService.js';
import { formatDurationMinutes, formatEventTimeRange } from '../../utils/calendarHelpers.js';
import {
  MEETING_ACTIVITY_LABELS,
  MEETING_TYPE_LABELS,
} from '../../utils/meetingHelpers.js';
import { DEMO_ACTOR_ID } from '../../utils/taskHelpers.js';
import MeetingDetailsPanel from '../../components/meetings/MeetingDetailsPanel.jsx';
import ParticipantResponse from '../../components/meetings/ParticipantResponse.jsx';

export default function MeetingDetailsPage() {
  const { meetingId } = useParams();
  const { user } = useAuth();
  const { activeOrgId, showToast } = useOrganization();
  const actorId = user?.membership_id || DEMO_ACTOR_ID;
  const [meeting, setMeeting] = useState(null);
  const [metadata, setMetadata] = useState(null);
  const [agendaCount, setAgendaCount] = useState(0);
  const [minutesCount, setMinutesCount] = useState(0);
  const [actionStats, setActionStats] = useState({ total: 0, completed: 0 });
  const [attendanceStats, setAttendanceStats] = useState({ total: 0, attended: 0, pct: 0 });
  const [activity, setActivity] = useState([]);
  const [members, setMembers] = useState([]);
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(
    async (signal) => {
      if (!meetingId) return;
      setLoading(true);
      setError('');
      try {
        const [evRes, metaRes, agRes, minRes, actRes, attRes, feedRes] = await Promise.all([
          getCalendarEvent(meetingId, DEMO_ACTOR_ID, signal),
          getMeetingMetadata(meetingId, signal).catch(() => null),
          listAgenda(meetingId, signal).catch(() => ({ results: [] })),
          listMeetingMinutes(meetingId, signal).catch(() => ({ results: [] })),
          listActionItems(meetingId, signal).catch(() => ({ results: [], total: 0, completed: 0 })),
          getAttendance(meetingId, signal).catch(() => ({
            total_participants: 0,
            attended_count: 0,
            attendance_percentage: 0,
          })),
          listMeetingActivity(meetingId, signal).catch(() => ({ results: [] })),
        ]);
        setMeeting(evRes);
        setMetadata(metaRes);
        setAgendaCount((agRes?.results || []).length);
        setMinutesCount((minRes?.results || []).length);
        setActionStats({ total: actRes?.total || 0, completed: actRes?.completed || 0 });
        setAttendanceStats({
          total: attRes?.total_participants || 0,
          attended: attRes?.attended_count || 0,
          pct: attRes?.attendance_percentage || 0,
        });
        setActivity(feedRes?.results || []);
      } catch (err) {
        if (err?.name !== 'CanceledError' && err?.name !== 'AbortError') {
          setError(extractApiErrorMessage(err, 'Unable to load meeting details.'));
        }
      } finally {
        setLoading(false);
      }
    },
    [meetingId]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadData(controller.signal);
    return () => controller.abort();
  }, [loadData]);

  useEffect(() => {
    if (!activeOrgId) return;
    let active = true;
    Promise.all([
      listOrganizationEmployees(activeOrgId, { page_size: 100 }).catch(() => ({ results: [] })),
      listFiles({ organization: activeOrgId, page_size: 50 }).catch(() => ({ results: [] })),
    ]).then(([empRes, fileRes]) => {
      if (!active) return;
      setMembers(empRes?.results || []);
      setFiles(fileRes?.results || []);
    });
    return () => {
      active = false;
    };
  }, [activeOrgId]);

  // Real-time WebSocket updates for meeting activity, status & attendance
  useEffect(() => {
    if (!meetingId || typeof window === 'undefined') return undefined;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const configuredWsBase = import.meta.env?.VITE_WS_BASE_URL?.trim();
    const wsBase = configuredWsBase
      ? configuredWsBase.replace(/\/+$/, '')
      : `${protocol}//${window.location.host}`;
    const wsUrl = `${wsBase}/ws/meetings/${meetingId}?actor_id=${encodeURIComponent(actorId)}`;
    let socket;
    try {
      socket = new WebSocket(wsUrl);
      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload?.event === 'meeting.activity_created' && payload.data) {
            setActivity((prev) => [payload.data, ...prev.filter((a) => a.id !== payload.data.id)]);
          } else if (
            payload?.event === 'meeting.status_updated' ||
            payload?.event === 'meeting.attendance_updated'
          ) {
            loadData();
          }
        } catch {
          // Ignore malformed ws frames
        }
      };
    } catch {
      // Ignore WS setup failures in restricted environments
    }
    return () => {
      try {
        socket?.close();
      } catch {
        // Ignore close errors
      }
    };
  }, [meetingId, actorId, loadData]);

  async function handleSaveMetadata(payload) {
    const updated = await updateMeetingMetadata(meetingId, payload);
    setMetadata(updated);
    showToast('Meeting classification updated.');
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-[1440px] space-y-4">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-slate-200/70" />
        <div className="h-64 animate-pulse rounded-xl bg-slate-200/60" />
      </div>
    );
  }

  if (error || !meeting) {
    return (
      <div className="mx-auto max-w-[1440px] space-y-4">
        <Link to="/meetings" className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Meetings
        </Link>
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
          {error || 'Meeting not found.'}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-5">
      <div className="space-y-2">
        <Link to="/meetings" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Meetings
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-blue-700">
                {MEETING_TYPE_LABELS[metadata?.meeting_type] || 'Meeting'}
              </span>
              <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                {meeting.status}
              </span>
            </div>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
              {meeting.title}
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1 tabular-nums">
                <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                {formatEventTimeRange(meeting.start_datetime, meeting.end_datetime, meeting.all_day)}
              </span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {formatDurationMinutes(meeting.start_datetime, meeting.end_datetime)}
              </span>
              {meeting.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {meeting.location}
                </span>
              )}
            </div>
          </div>

          <Link
            to="/decisions"
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Decision Register
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Link
          to={`/meetings/${meetingId}/agenda`}
          className="rounded-xl border border-slate-200 bg-white p-4 hover:border-blue-300"
        >
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase text-slate-500">
            <ClipboardList className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
            Agenda Items
          </p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">{agendaCount}</p>
        </Link>
        <Link
          to={`/meetings/${meetingId}/minutes`}
          className="rounded-xl border border-slate-200 bg-white p-4 hover:border-blue-300"
        >
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase text-slate-500">
            <FileText className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
            Minutes Entries
          </p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">{minutesCount}</p>
        </Link>
        <Link
          to={`/meetings/${meetingId}/action-items`}
          className="rounded-xl border border-slate-200 bg-white p-4 hover:border-blue-300"
        >
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase text-slate-500">
            <CheckSquare className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            Action Items
          </p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
            {actionStats.completed}/{actionStats.total}
          </p>
        </Link>
        <Link
          to={`/meetings/${meetingId}/attendance`}
          className="rounded-xl border border-slate-200 bg-white p-4 hover:border-blue-300"
        >
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase text-slate-500">
            <Users className="h-3.5 w-3.5 text-teal-600" aria-hidden="true" />
            Attendance
          </p>
          <p className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
            {attendanceStats.pct}%
          </p>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Overview & Description
            </h2>
            <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-line">
              {meeting.description || meeting.agenda || 'No meeting description provided.'}
            </p>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Participants ({(meeting.participants || []).length})
            </h2>
            {(meeting.participants || []).length === 0 ? (
              <p className="text-xs text-slate-400">No participants assigned yet.</p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {meeting.participants.map((p) => (
                  <ParticipantResponse key={p.id} participant={p} />
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Live Activity Timeline
            </h2>
            {activity.length === 0 ? (
              <p className="text-xs text-slate-400">No activity recorded yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100 text-xs">
                {activity.slice(0, 15).map((entry) => (
                  <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="text-slate-700">
                      <strong className="font-semibold text-slate-900">
                        {entry.actor_name || 'System'}
                      </strong>{' '}
                      {MEETING_ACTIVITY_LABELS[entry.action] || entry.action}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {String(entry.created_at || '').slice(0, 16).replace('T', ' ')}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <MeetingDetailsPanel
          key={metadata?.updated_at || meetingId}
          meeting={meeting}
          metadata={metadata}
          members={members}
          files={files}
          onSaveMetadata={handleSaveMetadata}
        />
      </div>
    </div>
  );
}
