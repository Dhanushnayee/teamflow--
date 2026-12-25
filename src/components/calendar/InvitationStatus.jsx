import { INVITATION_STATUS_STYLES } from '../../utils/calendarHelpers.js';

export default function InvitationStatus({ status = 'PENDING', compact = false }) {
  const key = String(status || 'PENDING').toUpperCase();
  const meta = INVITATION_STATUS_STYLES[key] || INVITATION_STATUS_STYLES.PENDING;

  if (compact) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 whitespace-nowrap shrink-0">
        <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
        {meta.label}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 ${meta.className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      {meta.label}
    </span>
  );
}
