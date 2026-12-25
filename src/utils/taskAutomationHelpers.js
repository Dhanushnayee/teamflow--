export const DEPENDENCY_TYPE_OPTIONS = [
  { value: 'finish_to_start', label: 'Finish to Start (FS)', short: 'FS' },
  { value: 'start_to_start', label: 'Start to Start (SS)', short: 'SS' },
  { value: 'finish_to_finish', label: 'Finish to Finish (FF)', short: 'FF' },
  { value: 'start_to_finish', label: 'Start to Finish (SF)', short: 'SF' },
];

export const DEPENDENCY_TYPE_LABEL = DEPENDENCY_TYPE_OPTIONS.reduce((acc, opt) => {
  acc[opt.value] = opt.label;
  return acc;
}, {});

export const RECURRENCE_FREQUENCY_OPTIONS = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
  { value: 'custom', label: 'Custom (days)' },
];

export const WEEKDAY_OPTIONS = [
  { value: 'mon', label: 'Mon' },
  { value: 'tue', label: 'Tue' },
  { value: 'wed', label: 'Wed' },
  { value: 'thu', label: 'Thu' },
  { value: 'fri', label: 'Fri' },
  { value: 'sat', label: 'Sat' },
  { value: 'sun', label: 'Sun' },
];

export const WORKFLOW_CATEGORY_OPTIONS = [
  { value: 'backlog', label: 'Backlog' },
  { value: 'todo', label: 'To Do' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'review', label: 'Review' },
  { value: 'done', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

export const STATUS_COLOR_SWATCHES = [
  '#94A3B8',
  '#0EA5E9',
  '#2563EB',
  '#6366F1',
  '#8B5CF6',
  '#F59E0B',
  '#10B981',
  '#F43F5E',
  '#14B8A6',
];

export const AUTOMATION_TRIGGER_OPTIONS = [
  { value: 'status_changed', label: 'When task status changes' },
  { value: 'task_assigned', label: 'When assignee changes' },
  { value: 'priority_changed', label: 'When priority changes' },
  { value: 'due_approaching', label: 'When due date is approaching' },
  { value: 'task_overdue', label: 'When a task becomes overdue' },
];

export const AUTOMATION_TRIGGER_LABEL = AUTOMATION_TRIGGER_OPTIONS.reduce((acc, opt) => {
  acc[opt.value] = opt.label;
  return acc;
}, {});

export const AUTOMATION_CONDITION_FIELDS = [
  { value: 'status', label: 'Status' },
  { value: 'priority', label: 'Priority' },
  { value: 'assignee', label: 'Assignee' },
  { value: 'project', label: 'Project' },
  { value: 'team', label: 'Team' },
];

export const AUTOMATION_CONDITION_OPS = [
  { value: 'eq', label: 'equals' },
  { value: 'neq', label: 'does not equal' },
  { value: 'in', label: 'is one of (comma-separated)' },
  { value: 'exists', label: 'is set' },
];

export const AUTOMATION_ACTION_TYPES = [
  { value: 'record_activity', label: 'Record activity log entry' },
  { value: 'notify_assignee', label: 'Notify task assignee' },
  { value: 'notify_project_manager', label: 'Notify project manager' },
  { value: 'notify_project_members', label: 'Notify project members' },
  { value: 'create_reminder', label: 'Send reminder notification' },
  { value: 'set_priority', label: 'Set task priority' },
  { value: 'send_slack_notification', label: 'Send Slack channel notification' },
  { value: 'send_teams_notification', label: 'Send Microsoft Teams notification' },
  { value: 'sync_google_calendar', label: 'Synchronize with Google Calendar' },
  { value: 'dispatch_webhook', label: 'Dispatch signed webhook event' },
];

export const SLA_STATUS_STYLE = {
  on_track: {
    label: 'On Track',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  at_risk: {
    label: 'At Risk',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  breached: {
    label: 'Breached',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
  met: {
    label: 'Met',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    dotClass: 'bg-sky-500',
  },
  none: {
    label: 'Not Configured',
    badgeClass: 'bg-slate-50 text-slate-600 border-slate-200',
    dotClass: 'bg-slate-400',
  },
};

export function formatDurationMinutes(minutes) {
  const safe = Math.max(0, Math.round(Number(minutes || 0)));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export function formatElapsedSeconds(seconds) {
  const safe = Math.max(0, Math.floor(Number(seconds || 0)));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

export function formatSlaRemaining(minutesRemaining) {
  if (minutesRemaining === null || minutesRemaining === undefined) return '—';
  const num = Number(minutesRemaining);
  if (!Number.isFinite(num)) return '—';
  const abs = Math.abs(Math.round(num));
  const formatted = formatDurationMinutes(abs);
  return num < 0 ? `${formatted} overdue` : `${formatted} remaining`;
}

export function formatRecurrenceSummary(rec) {
  if (!rec) return 'Not recurring';
  const interval = Number(rec.interval || 1);
  if (rec.frequency === 'daily') return interval === 1 ? 'Every day' : `Every ${interval} days`;
  if (rec.frequency === 'weekly') {
    const days = Array.isArray(rec.weekdays) && rec.weekdays.length > 0
      ? rec.weekdays
          .map((d) => WEEKDAY_OPTIONS.find((w) => w.value === String(d).toLowerCase().slice(0, 3))?.label)
          .filter(Boolean)
          .join(', ')
      : '';
    const base = interval === 1 ? 'Weekly' : `Every ${interval} weeks`;
    return days ? `${base} on ${days}` : base;
  }
  if (rec.frequency === 'monthly') {
    const base = interval === 1 ? 'Monthly' : `Every ${interval} months`;
    return rec.monthly_day ? `${base} (day ${rec.monthly_day})` : base;
  }
  if (rec.frequency === 'yearly') return interval === 1 ? 'Yearly' : `Every ${interval} years`;
  return `Every ${interval} day(s)`;
}
