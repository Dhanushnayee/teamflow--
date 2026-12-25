export const MEETING_TYPE_OPTIONS = [
  { value: 'TEAM_MEETING', label: 'Team Meeting' },
  { value: 'PROJECT_MEETING', label: 'Project Meeting' },
  { value: 'ONE_TO_ONE', label: 'One-to-One Meeting' },
  { value: 'ORGANIZATION_MEETING', label: 'Organization Meeting' },
  { value: 'SPRINT_PLANNING', label: 'Sprint Planning' },
  { value: 'DAILY_STANDUP', label: 'Daily Standup' },
  { value: 'SPRINT_REVIEW', label: 'Sprint Review' },
  { value: 'RETROSPECTIVE', label: 'Retrospective' },
  { value: 'CLIENT_MEETING', label: 'Client Meeting' },
];

export const MEETING_TYPE_LABELS = Object.fromEntries(
  MEETING_TYPE_OPTIONS.map((o) => [o.value, o.label])
);

export const AGENDA_STATUS_OPTIONS = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'SKIPPED', label: 'Skipped' },
];

export const DECISION_STATUS_OPTIONS = [
  { value: 'PROPOSED', label: 'Proposed' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'SUPERSEDED', label: 'Superseded' },
];

export const DECISION_STATUS_STYLES = {
  PROPOSED: 'border-amber-200 bg-amber-50 text-amber-700',
  APPROVED: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  REJECTED: 'border-rose-200 bg-rose-50 text-rose-700',
  SUPERSEDED: 'border-slate-200 bg-slate-100 text-slate-600',
};

export const ACTION_ITEM_PRIORITY_OPTIONS = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'URGENT', label: 'Urgent' },
];

export const ACTION_ITEM_STATUS_STYLES = {
  OPEN: 'border-slate-200 bg-slate-50 text-slate-700',
  IN_PROGRESS: 'border-blue-200 bg-blue-50 text-blue-700',
  DONE: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  CANCELLED: 'border-rose-200 bg-rose-50 text-rose-700',
};

export const ATTENDANCE_STATUS_OPTIONS = [
  { value: 'INVITED', label: 'Invited' },
  { value: 'ACCEPTED', label: 'Accepted' },
  { value: 'DECLINED', label: 'Declined' },
  { value: 'TENTATIVE', label: 'Tentative' },
  { value: 'ATTENDED', label: 'Attended' },
  { value: 'ABSENT', label: 'Absent' },
];

export const ATTENDANCE_STATUS_STYLES = {
  INVITED: 'border-slate-200 bg-slate-50 text-slate-600',
  ACCEPTED: 'border-blue-200 bg-blue-50 text-blue-700',
  DECLINED: 'border-rose-200 bg-rose-50 text-rose-700',
  TENTATIVE: 'border-amber-200 bg-amber-50 text-amber-700',
  ATTENDED: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  ABSENT: 'border-rose-200 bg-rose-50 text-rose-700',
};

export const MEETING_ACTIVITY_LABELS = {
  metadata_updated: 'updated meeting details',
  agenda_added: 'added an agenda item',
  agenda_updated: 'updated an agenda item',
  agenda_deleted: 'removed an agenda item',
  minutes_created: 'drafted meeting minutes',
  minutes_updated: 'updated meeting minutes',
  minutes_published: 'published meeting minutes',
  decision_created: 'proposed a decision',
  decision_approved: 'approved a decision',
  decision_rejected: 'rejected a decision',
  decision_superseded: 'superseded a decision',
  action_item_created: 'created an action item',
  action_item_task_created: 'converted an action item to a task',
  attendance_updated: 'updated participant attendance',
};

export function sanitizePlainTextClient(value) {
  return String(value ?? '')
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<[^>]+>/g, '')
    .trim();
}

export function calculateAgendaTotalMinutes(items = []) {
  return items.reduce((sum, item) => sum + Math.max(0, Number(item.duration_minutes) || 0), 0);
}

export function calculateMeetingDurationMinutes(meeting) {
  if (!meeting?.start_datetime || !meeting?.end_datetime) return 0;
  return Math.max(
    0,
    Math.round((new Date(meeting.end_datetime) - new Date(meeting.start_datetime)) / 60000)
  );
}

export function calculateAttendancePercentage(records = []) {
  if (!records.length) return 0;
  const attended = records.filter((r) => r.attendance_status === 'ATTENDED').length;
  return Math.round((attended / records.length) * 1000) / 10;
}
