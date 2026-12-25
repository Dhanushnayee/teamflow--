/**
 * Pure data helpers for the My Workspace personal launchpad (/workspace).
 */

export const DEFAULT_LAYOUT_PREFERENCES = {
  show_pinned_projects: true,
  show_focus: true,
  show_schedule: true,
  show_recent_updates: true,
  show_recent_items: true,
  focus_default_tab: 'all',
  compact_cards: false,
};

export const FOCUS_TABS = [
  { id: 'all', label: 'Assigned' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'today', label: 'Due Today' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'high_priority', label: 'High Priority' },
];

export function getGreetingLabel(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function getTodayIso(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatWorkspaceDate(date = new Date()) {
  return date.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Compute real task-based progress for each project using actual task rows.
 */
export function computeProjectProgressMap(projects = [], tasks = []) {
  const counts = new Map();
  for (const task of tasks) {
    const pid = Number(task?.project ?? task?.project_id);
    if (!Number.isInteger(pid) || pid <= 0) continue;
    const status = String(task.status || '').toLowerCase();
    if (status === 'cancelled') continue;
    const prev = counts.get(pid) || { total: 0, done: 0 };
    prev.total += 1;
    if (status === 'done' || status === 'completed') prev.done += 1;
    counts.set(pid, prev);
  }

  const map = {};
  for (const project of projects) {
    const pid = Number(project.id);
    const stat = counts.get(pid);
    if (stat && stat.total > 0) {
      map[pid] = {
        totalTasks: stat.total,
        completedTasks: stat.done,
        progress: Math.round((stat.done / stat.total) * 100),
      };
    } else {
      map[pid] = {
        totalTasks: Number(project.task_count) || 0,
        completedTasks: 0,
        progress: Math.max(0, Math.min(100, Number(project.progress_percentage) || 0)),
      };
    }
  }
  return map;
}

/**
 * Order pinned projects strictly according to the user's saved pinned_project_ids.
 */
export function resolvePinnedProjects(pinnedIds = [], allProjects = [], progressMap = {}) {
  const byId = new Map(allProjects.map((p) => [Number(p.id), p]));
  const result = [];
  for (const rawId of pinnedIds) {
    const proj = byId.get(Number(rawId));
    if (!proj) continue;
    const stat = progressMap[Number(proj.id)] || {
      totalTasks: 0,
      completedTasks: 0,
      progress: Number(proj.progress_percentage) || 0,
    };
    result.push({
      ...proj,
      computed_progress: stat.progress,
      completed_tasks_count: stat.completedTasks,
      total_tasks_count: stat.totalTasks,
    });
  }
  return result;
}

/**
 * Reorder a pinned ID array by moving an item up/down or from source index to target index.
 */
export function reorderPinnedIds(ids = [], fromIndex, toIndex) {
  const next = Array.isArray(ids) ? [...ids] : [];
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= next.length ||
    toIndex >= next.length ||
    fromIndex === toIndex
  ) {
    return next;
  }
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

/**
 * Categorize assigned tasks for My Focus tabs and productivity summary metrics.
 */
export function categorizeFocusTasks(tasks = [], todayIso = getTodayIso()) {
  const active = tasks.filter((t) => {
    const st = String(t.status || '').toLowerCase();
    return st !== 'done' && st !== 'cancelled';
  });
  const completed = tasks.filter((t) => String(t.status || '').toLowerCase() === 'done');

  const overdue = active.filter((t) => t.is_overdue || (t.due_date && t.due_date < todayIso));
  const today = active.filter((t) => t.due_date === todayIso);
  const upcoming = active.filter((t) => t.due_date && t.due_date > todayIso);
  const highPriority = active.filter((t) => {
    const p = String(t.priority || '').toLowerCase();
    return p === 'high' || p === 'urgent';
  });

  const byDueAsc = (a, b) => {
    if (!a.due_date && !b.due_date) return 0;
    if (!a.due_date) return 1;
    if (!b.due_date) return -1;
    return String(a.due_date).localeCompare(String(b.due_date));
  };

  return {
    all: [...active].sort(byDueAsc),
    overdue: [...overdue].sort(byDueAsc),
    today: [...today].sort(byDueAsc),
    upcoming: [...upcoming].sort(byDueAsc),
    high_priority: [...highPriority].sort(byDueAsc),
    completedCount: completed.length,
    totalCount: tasks.length,
    activeCount: active.length,
  };
}

export function buildProductivitySummary(focusBuckets, upcomingCount = 0) {
  const parts = [];
  if (focusBuckets.overdue.length > 0) {
    parts.push(`${focusBuckets.overdue.length} overdue`);
  }
  if (focusBuckets.today.length > 0) {
    parts.push(`${focusBuckets.today.length} due today`);
  }
  if (upcomingCount > 0) {
    parts.push(`${upcomingCount} upcoming event${upcomingCount === 1 ? '' : 's'}`);
  }
  if (parts.length === 0) {
    return focusBuckets.activeCount > 0
      ? `You have ${focusBuckets.activeCount} active task${focusBuckets.activeCount === 1 ? '' : 's'} with nothing overdue today.`
      : 'All caught up — no overdue tasks or urgent deadlines right now.';
  }
  return `Today at a glance: ${parts.join(' · ')}.`;
}

/**
 * Merge activities, user notifications/mentions, and recent files into one chronological stream.
 */
export function mergeRecentUpdates({ activities = [], notifications = [], files = [] } = {}, limit = 12) {
  const items = [];

  for (const a of activities) {
    items.push({
      id: `act-${a.id}`,
      kind: String(a.category || 'ACTIVITY').toUpperCase(),
      title: a.description || a.action || 'Workspace update',
      meta: a.actor_name || 'Team member',
      href: typeof a.action_url === 'string' && a.action_url.startsWith('/') ? a.action_url : '/activity',
      timestamp: a.created_at,
    });
  }

  for (const n of notifications) {
    const isMention =
      String(n.notification_type || n.event_type || '').toLowerCase().includes('mention') ||
      String(n.title || '').toLowerCase().includes('mention');
    items.push({
      id: `notif-${n.id}`,
      kind: isMention ? 'MENTION' : String(n.category || 'NOTIFICATION').toUpperCase(),
      title: n.message || n.title || 'Notification',
      meta: n.is_read ? 'Notification' : 'Unread',
      href: typeof n.action_url === 'string' && n.action_url.startsWith('/') ? n.action_url : '/notifications',
      timestamp: n.created_at,
      unread: !n.is_read,
    });
  }

  for (const f of files) {
    items.push({
      id: `file-${f.id}`,
      kind: 'FILE',
      title: `File updated: ${f.original_filename || f.name || 'Document'}`,
      meta: f.uploaded_by_name || f.project_name || 'Documents',
      href: `/files/${f.id}`,
      timestamp: f.updated_at || f.created_at,
    });
  }

  return items
    .filter((item) => item.timestamp)
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, limit);
}

export function resolveRecentItems(recentEntries = [], catalog = []) {
  const byId = new Map(catalog.map((item) => [Number(item.id), item]));
  const result = [];
  for (const entry of recentEntries) {
    const found = byId.get(Number(entry?.id));
    if (!found) continue;
    result.push({
      ...found,
      viewed_at: entry.viewed_at,
    });
  }
  return result;
}
