import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import { getCalendarEvent } from '../../services/calendarService.js';
import {
  exportAttendanceCsvFile,
  getAttendance,
  updateAttendance,
} from '../../services/meetingService.js';
import { DEMO_ACTOR_ID } from '../../utils/taskHelpers.js';
import AttendanceManager from '../../components/meetings/AttendanceManager.jsx';

export default function MeetingAttendancePage() {
  const { meetingId } = useParams();
  const { showToast } = useOrganization();
  const [meeting, setMeeting] = useState(null);
  const [attendance, setAttendance] = useState(null);
  const [busyParticipantId, setBusyParticipantId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      try {
        const [evRes, attRes] = await Promise.all([
          getCalendarEvent(meetingId, DEMO_ACTOR_ID, signal),
          getAttendance(meetingId, signal),
        ]);
        setMeeting(evRes);
        setAttendance(attRes);
      } catch (err) {
        if (err?.name !== 'CanceledError' && err?.name !== 'AbortError') {
          setError(extractApiErrorMessage(err, 'Unable to load attendance records.'));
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

  async function handleUpdateStatus(participantId, attendanceStatus) {
    setBusyParticipantId(participantId);
    try {
      const updated = await updateAttendance(meetingId, {
        participant_id: participantId,
        attendance_status: attendanceStatus,
      });
      setAttendance(updated);
      showToast('Attendance updated.');
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to update attendance.'), 'error');
    } finally {
      setBusyParticipantId(null);
    }
  }

  async function handleExport() {
    try {
      await exportAttendanceCsvFile(meetingId);
      showToast('Attendance CSV exported.');
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to export CSV.'), 'error');
    }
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
          Meeting Attendance
        </h1>
        <p className="text-sm text-slate-500">
          Track participant attendance extending RSVP status and export formula-safe CSV reports.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-56 animate-pulse rounded-xl bg-slate-200/60" />
      ) : (
        <AttendanceManager
          attendance={attendance}
          busyParticipantId={busyParticipantId}
          onUpdateStatus={handleUpdateStatus}
          onExportCsv={handleExport}
        />
      )}
    </div>
  );
}
