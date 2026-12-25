/**
 * Shared constants, validation helpers, date/timezone formatters,
 * and FullCalendar event mapping for TeamFlow Phase 9.
 */

export const EVENT_TYPE_OPTIONS = [
  { value: 'MEETING', label: 'Meeting' },
  { value: 'DEADLINE', label: 'Deadline' },
  { value: 'MILESTONE', label: 'Milestone' },
  { value: 'PERSONAL', label: 'Personal' },
  { value: 'TEAM_EVENT', label: 'Team Event' },
  { value: 'COMPANY_EVENT', label: 'Company Event' },
  { value: 'HOLIDAY', label: 'Holiday' },
  { value: 'OTHER', label: 'Other' },
];

export const EVENT_STATUS_OPTIONS = [
  { value: 'SCHEDULED', label: 'Scheduled' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

export const EVENT_VISIBILITY_OPTIONS = [
  { value: 'PERSONAL', label: 'Personal (Only me & invitees)' },
  { value: 'TEAM', label: 'Team' },
  { value: 'PROJECT', label: 'Project' },
  { value: 'ORGANIZATION', label: 'Organization' },
];

export const RECURRENCE_FREQUENCY_OPTIONS = [
  { value: 'NONE', label: 'Does not repeat' },
  { value: 'DAILY', label: 'Daily' },
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'YEARLY', label: 'Yearly' },
  { value: 'CUSTOM', label: 'Custom' },
];

export const REMINDER_TYPE_OPTIONS = [
  { value: '', label: 'No reminder' },
  { value: 'AT_TIME', label: 'At time of event' },
  { value: '5_MIN', label: '5 minutes before' },
  { value: '15_MIN', label: '15 minutes before' },
  { value: '30_MIN', label: '30 minutes before' },
  { value: '1_HOUR', label: '1 hour before' },
  { value: '1_DAY', label: '1 day before' },
  { value: 'CUSTOM', label: 'Custom date & time' },
];

export const WEEKDAY_OPTIONS = [
  { value: 0, short: 'Mon', label: 'Monday' },
  { value: 1, short: 'Tue', label: 'Tuesday' },
  { value: 2, short: 'Wed', label: 'Wednesday' },
  { value: 3, short: 'Thu', label: 'Thursday' },
  { value: 4, short: 'Fri', label: 'Friday' },
  { value: 5, short: 'Sat', label: 'Saturday' },
  { value: 6, short: 'Sun', label: 'Sunday' },
];

export const EVENT_TYPE_STYLES = {
  MEETING: {
    label: 'Meeting',
    bg: '#2563eb',
    border: '#1d4ed8',
    text: '#ffffff',
    dotClass: 'bg-blue-600',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    textClass: 'text-blue-700',
  },
  DEADLINE: {
    label: 'Deadline',
    bg: '#d97706',
    border: '#b45309',
    text: '#ffffff',
    dotClass: 'bg-amber-600',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    textClass: 'text-amber-700',
  },
  MILESTONE: {
    label: 'Milestone',
    bg: '#4f46e5',
    border: '#4338ca',
    text: '#ffffff',
    dotClass: 'bg-indigo-600',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    textClass: 'text-indigo-700',
  },
  PERSONAL: {
    label: 'Personal',
    bg: '#475569',
    border: '#334155',
    text: '#ffffff',
    dotClass: 'bg-slate-600',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    textClass: 'text-slate-700',
  },
  TEAM_EVENT: {
    label: 'Team Event',
    bg: '#0891b2',
    border: '#0e7490',
    text: '#ffffff',
    dotClass: 'bg-cyan-600',
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    textClass: 'text-cyan-700',
  },
  COMPANY_EVENT: {
    label: 'Company Event',
    bg: '#059669',
    border: '#047857',
    text: '#ffffff',
    dotClass: 'bg-emerald-600',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    textClass: 'text-emerald-700',
  },
  HOLIDAY: {
    label: 'Holiday',
    bg: '#0f766e',
    border: '#115e59',
    text: '#ffffff',
    dotClass: 'bg-teal-700',
    badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    textClass: 'text-teal-700',
  },
  OTHER: {
    label: 'Other',
    bg: '#64748b',
    border: '#475569',
    text: '#ffffff',
    dotClass: 'bg-slate-500',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    textClass: 'text-slate-600',
  },
};

export const STATUS_STYLES = {
  SCHEDULED: { label: 'Scheduled', textClass: 'text-blue-700', dotClass: 'bg-blue-500' },
  IN_PROGRESS: { label: 'In Progress', textClass: 'text-amber-700', dotClass: 'bg-amber-500' },
  COMPLETED: { label: 'Completed', textClass: 'text-emerald-700', dotClass: 'bg-emerald-500' },
  CANCELLED: { label: 'Cancelled', textClass: 'text-slate-500 line-through', dotClass: 'bg-slate-400' },
};

export const INVITATION_STATUS_STYLES = {
  ACCEPTED: { label: 'Accepted', className: 'bg-emerald-50 text-emerald-700 border-emerald-200', dotClass: 'bg-emerald-500' },
  DECLINED: { label: 'Declined', className: 'bg-rose-50 text-rose-700 border-rose-200', dotClass: 'bg-rose-500' },
  TENTATIVE: { label: 'Tentative', className: 'bg-amber-50 text-amber-800 border-amber-200', dotClass: 'bg-amber-500' },
  PENDING: { label: 'Pending', className: 'bg-slate-100 text-slate-600 border-slate-200', dotClass: 'bg-slate-400' },
};

export function getEventTypeStyle(eventType) {
  return EVENT_TYPE_STYLES[String(eventType || '').toUpperCase()] || EVENT_TYPE_STYLES.OTHER;
}

export function getEventStatusLabel(status) {
  return STATUS_STYLES[String(status || '').toUpperCase()]?.label || 'Scheduled';
}

export function isSafeMeetingUrl(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function toDateTimeLocalValue(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromDateTimeLocalValue(localValue) {
  if (!localValue) return '';
  const date = new Date(localValue);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString();
}

export function getLocalTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function validateEventDates(startValue, endValue) {
  if (!startValue || !endValue) {
    return 'Both start and end date/times are required.';
  }
  const start = new Date(startValue);
  const end = new Date(endValue);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return 'Enter valid start and end date/times.';
  }
  if (end.getTime() <= start.getTime()) {
    return 'End date/time must be later than start date/time.';
  }
  return '';
}

export function formatEventTimeRange(startIso, endIso, allDay = false, timezone = undefined) {
  if (!startIso) return '';
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) return '';
  const tzOpts = timezone ? { timeZone: timezone } : {};
  try {
    const dateFmt = new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      ...tzOpts,
    });
    if (allDay) {
      return `${dateFmt.format(start)} · All day`;
    }
    const timeFmt = new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      ...tzOpts,
    });
    const end = endIso ? new Date(endIso) : null;
    if (!end || Number.isNaN(end.getTime())) {
      return `${dateFmt.format(start)} · ${timeFmt.format(start)}`;
    }
    const sameDay = dateFmt.format(start) === dateFmt.format(end);
    if (sameDay) {
      return `${dateFmt.format(start)} · ${timeFmt.format(start)} – ${timeFmt.format(end)}`;
    }
    return `${dateFmt.format(start)}, ${timeFmt.format(start)} – ${dateFmt.format(end)}, ${timeFmt.format(end)}`;
  } catch {
    return start.toLocaleString();
  }
}

export function formatDurationMinutes(startIso, endIso) {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return '';
  const mins = Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000));
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hours}h ${rem}m` : `${hours}h`;
}

export function formatRecurrenceSummary(rule) {
  if (!rule || !rule.frequency || rule.frequency === 'NONE') return 'Does not repeat';
  const interval = Math.max(Number(rule.interval) || 1, 1);
  const freqMap = {
    DAILY: interval === 1 ? 'Daily' : `Every ${interval} days`,
    WEEKLY: interval === 1 ? 'Weekly' : `Every ${interval} weeks`,
    MONTHLY: interval === 1 ? 'Monthly' : `Every ${interval} months`,
    YEARLY: interval === 1 ? 'Yearly' : `Every ${interval} years`,
    CUSTOM: interval === 1 ? 'Custom schedule' : `Every ${interval} periods`,
  };
  let summary = freqMap[rule.frequency] || 'Recurring';
  if (Array.isArray(rule.weekdays) && rule.weekdays.length > 0) {
    const names = rule.weekdays
      .map((d) => WEEKDAY_OPTIONS.find((w) => w.value === Number(d))?.short)
      .filter(Boolean);
    if (names.length > 0) {
      summary += ` on ${names.join(', ')}`;
    }
  }
  if (rule.end_date) {
    summary += ` until ${rule.end_date}`;
  } else if (rule.occurrence_limit) {
    summary += `, ${rule.occurrence_limit} times`;
  }
  return summary;
}

export function toFullCalendarEvent(item) {
  const isIntegrated = item.source_type === 'TASK' || item.source_type === 'MILESTONE';
  const isOverdue = Boolean(item.is_overdue);
  const isCancelled = item.status === 'CANCELLED';
  const style = getEventTypeStyle(item.event_type);

  let bg = style.bg;
  let border = style.border;
  if (isOverdue) {
    bg = '#be123c';
    border = '#9f1239';
  } else if (isCancelled) {
    bg = '#94a3b8';
    border = '#64748b';
  }

  return {
    id: String(item.occurrence_id || item.id),
    title: item.title,
    start: item.start_datetime,
    end: item.end_datetime,
    allDay: Boolean(item.all_day),
    editable: !isIntegrated,
    durationEditable: !isIntegrated,
    backgroundColor: bg,
    borderColor: border,
    textColor: style.text,
    classNames: [
      isCancelled ? 'tf-fc-cancelled' : '',
      isOverdue ? 'tf-fc-overdue' : '',
      isIntegrated ? 'tf-fc-integrated' : '',
    ].filter(Boolean),
    extendedProps: {
      rawId: item.source_type === 'EVENT' ? item.id : item.source_id,
      source_type: item.source_type || 'EVENT',
      event_type: item.event_type,
      status: item.status,
      is_overdue: isOverdue,
      is_recurring_instance: Boolean(item.is_recurring_instance),
      occurrence_date: item.occurrence_date || null,
      link_url: item.link_url || null,
      location: item.location || '',
      meeting_link: item.meeting_link || '',
      related_project_detail: item.related_project_detail || null,
      related_team_detail: item.related_team_detail || null,
      visibility: item.visibility || 'PERSONAL',
      raw: item,
    },
  };
}
