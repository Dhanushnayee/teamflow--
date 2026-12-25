import { Download, Users } from 'lucide-react';
import {
  ATTENDANCE_STATUS_OPTIONS,
  ATTENDANCE_STATUS_STYLES,
} from '../../utils/meetingHelpers.js';

export default function AttendanceManager({
  attendance,
  onUpdateStatus,
  onExportCsv,
  busyParticipantId = null,
}) {
  const rows = attendance?.results || [];
  const total = attendance?.total_participants ?? rows.length;
  const attended = attendance?.attended_count ?? 0;
  const pct = attendance?.attendance_percentage ?? 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-slate-900">
              <Users className="h-4 w-4 text-blue-600" aria-hidden="true" />
              Attendance Rate
            </span>
            <span className="font-semibold text-slate-900 tabular-nums">
              {pct}% ({attended}/{total} attended)
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={() => onExportCsv?.()}
          disabled={!rows.length}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer shrink-0"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Export CSV
        </button>
      </div>

      {!rows.length ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-xs text-slate-500">
          No participants invited to this meeting yet.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Participant</th>
                <th className="px-4 py-3">RSVP</th>
                <th className="px-4 py-3">Attendance Status</th>
                <th className="px-4 py-3">Recorded At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row) => {
                const badgeStyle =
                  ATTENDANCE_STATUS_STYLES[row.attendance_status] ||
                  ATTENDANCE_STATUS_STYLES.INVITED;
                return (
                  <tr key={row.participant_id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{row.full_name}</p>
                      {row.email && <p className="text-[11px] text-slate-400">{row.email}</p>}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {row.invitation_status || 'PENDING'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${badgeStyle}`}>
                          {row.attendance_status}
                        </span>
                        <select
                          aria-label={`Attendance status for ${row.full_name}`}
                          disabled={busyParticipantId === row.participant_id}
                          value={row.attendance_status}
                          onChange={(e) =>
                            onUpdateStatus?.(row.participant_id, e.target.value)
                          }
                          className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700"
                        >
                          {ATTENDANCE_STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-500 tabular-nums whitespace-nowrap">
                      {row.recorded_at
                        ? String(row.recorded_at).slice(0, 16).replace('T', ' ')
                        : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
