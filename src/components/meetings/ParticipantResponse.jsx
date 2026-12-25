import { ATTENDANCE_STATUS_STYLES } from '../../utils/meetingHelpers.js';

export default function ParticipantResponse({ status = 'INVITED' }) {
  const cls = ATTENDANCE_STATUS_STYLES[status] || ATTENDANCE_STATUS_STYLES.INVITED;
  return (
    <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${cls}`}>
      {status}
    </span>
  );
}
