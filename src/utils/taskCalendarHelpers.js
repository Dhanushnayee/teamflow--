export const CALENDAR_VIEWS = [
  { id: 'month', label: 'Month' },
  { id: 'week', label: 'Week' },
  { id: 'day', label: 'Day' },
  { id: 'agenda', label: 'Agenda' },
];

export const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MONTH_VISIBLE_TASKS_LIMIT = 3;

export function formatDateKey(date) {
  const d = date instanceof Date ? date : new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKey(key) {
  if (!key || typeof key !== 'string') return new Date();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(key.trim());
  if (!match) return new Date(key);
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function getTodayKey() {
  return formatDateKey(new Date());
}

export function addDaysToDate(date, days) {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  return next;
}

export function getMonthGridDays(anchorDate, todayKey = getTodayKey()) {
  const year = anchorDate.getFullYear();
  const month = anchorDate.getMonth();
  const firstOfMonth = new Date(year, month, 1);
  const lastOfMonth = new Date(year, month + 1, 0);
  const startOffset = firstOfMonth.getDay();
  const totalDaysInMonth = lastOfMonth.getDate();
  const cellCount = Math.ceil((startOffset + totalDaysInMonth) / 7) * 7;

  const gridStart = new Date(year, month, 1 - startOffset);
  const days = [];
  for (let i = 0; i < cellCount; i += 1) {
    const date = addDaysToDate(gridStart, i);
    const key = formatDateKey(date);
    const dayOfWeek = date.getDay();
    days.push({
      key,
      date,
      dayNumber: date.getDate(),
      inCurrentMonth: date.getMonth() === month,
      isToday: key === todayKey,
      isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
    });
  }
  return days;
}

export function getWeekDays(anchorDate, todayKey = getTodayKey()) {
  const start = addDaysToDate(anchorDate, -anchorDate.getDay());
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDaysToDate(start, i);
    const key = formatDateKey(date);
    const dayOfWeek = date.getDay();
    return {
      key,
      date,
      dayNumber: date.getDate(),
      inCurrentMonth: date.getMonth() === anchorDate.getMonth(),
      isToday: key === todayKey,
      isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
    };
  });
}

export function getVisibleDateRange(view, anchorDate) {
  if (view === 'day') {
    const key = formatDateKey(anchorDate);
    return { start: key, end: key };
  }
  if (view === 'week') {
    const days = getWeekDays(anchorDate);
    return { start: days[0].key, end: days[6].key };
  }
  if (view === 'agenda') {
    const first = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
    const last = new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 0);
    return { start: formatDateKey(first), end: formatDateKey(last) };
  }
  const days = getMonthGridDays(anchorDate);
  return { start: days[0].key, end: days[days.length - 1].key };
}

export function shiftCalendarDate(view, anchorDate, delta) {
  if (view === 'day') {
    return addDaysToDate(anchorDate, delta);
  }
  if (view === 'week') {
    return addDaysToDate(anchorDate, delta * 7);
  }
  return new Date(anchorDate.getFullYear(), anchorDate.getMonth() + delta, 1);
}

export function getCalendarHeading(view, anchorDate) {
  if (view === 'day') {
    return anchorDate.toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }
  if (view === 'week') {
    const days = getWeekDays(anchorDate);
    const start = days[0].date;
    const end = days[6].date;
    const sameYear = start.getFullYear() === end.getFullYear();
    const startLabel = start.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      ...(sameYear ? {} : { year: 'numeric' }),
    });
    const endLabel = end.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    return `${startLabel} – ${endLabel}`;
  }
  const monthYear = anchorDate.toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
  return view === 'agenda' ? `${monthYear} · Agenda` : monthYear;
}

export function formatDisplayDate(dateKey) {
  if (!dateKey) return 'No due date';
  const date = parseDateKey(dateKey);
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortDueDate(dateKey) {
  if (!dateKey) return 'Unscheduled';
  const date = parseDateKey(dateKey);
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function isTaskOverdueLocal(task, todayKey = getTodayKey()) {
  if (!task?.due_date) return false;
  if (task.status === 'done' || task.status === 'cancelled') return false;
  return task.due_date < todayKey;
}

const PRIORITY_WEIGHT = { critical: 4, high: 3, medium: 2, low: 1 };

export function sortCalendarTasks(tasks = []) {
  return [...tasks].sort((a, b) => {
    const pDiff = (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
    if (pDiff !== 0) return pDiff;
    const dDiff = String(a.due_date || '9999-12-31').localeCompare(
      String(b.due_date || '9999-12-31')
    );
    if (dDiff !== 0) return dDiff;
    return Number(a.id || 0) - Number(b.id || 0);
  });
}

export function groupTasksByDueDate(tasks = []) {
  const map = new Map();
  for (const task of tasks) {
    if (!task?.due_date) continue;
    const key = String(task.due_date).slice(0, 10);
    const list = map.get(key) || [];
    list.push(task);
    map.set(key, list);
  }
  for (const [key, list] of map.entries()) {
    map.set(key, sortCalendarTasks(list));
  }
  return map;
}

export function getCalendarStatusBadgeClass(status) {
  switch (status) {
    case 'todo':
      return 'tcal-status-todo';
    case 'in_progress':
      return 'tcal-status-in-progress';
    case 'in_review':
      return 'tcal-status-in-review';
    case 'done':
      return 'tcal-status-done';
    case 'cancelled':
      return 'tcal-status-cancelled';
    default:
      return 'tcal-status-backlog';
  }
}

export function getCalendarPriorityAccentClass(priority) {
  switch (priority) {
    case 'critical':
      return 'tcal-priority-critical';
    case 'high':
      return 'tcal-priority-high';
    case 'medium':
      return 'tcal-priority-medium';
    default:
      return 'tcal-priority-low';
  }
}

export function getAssigneeInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
