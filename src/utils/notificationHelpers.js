/**
 * Shared constants, formatters, deduplication, and safe URL checks
 * for TeamFlow Phase 10 Notifications & Activity Center.
 */

export const NOTIFICATION_CATEGORIES = [
  { value: 'TASK', label: 'Tasks', description: 'Assignments, status/priority changes, comments, mentions, and due reminders.' },
  { value: 'PROJECT', label: 'Projects', description: 'Project updates, member changes, milestones, and status transitions.' },
  { value: 'TEAM', label: 'Teams', description: 'Team membership updates, leader changes, and team edits.' },
  { value: 'CHAT', label: 'Chat & Messages', description: 'Direct messages, group messages, mentions, and channel invitations.' },
  { value: 'CALENDAR', label: 'Calendar Events', description: 'Event invitations, updates, cancellations, and reminders.' },
  { value: 'MEETING', label: 'Meetings', description: 'Meeting invites, RSVPs, reschedules, cancellations, and start reminders.' },
  { value: 'ORGANIZATION', label: 'Organization', description: 'Company announcements, new members, and role changes.' },
  { value: 'SYSTEM', label: 'System', description: 'Workspace notices and platform alerts.' },
];

export const CATEGORY_STYLES = {
  TASK: { label: 'Task', dotClass: 'bg-amber-500', textClass: 'text-amber-700', bgClass: 'bg-amber-50 border-amber-200' },
  PROJECT: { label: 'Project', dotClass: 'bg-indigo-500', textClass: 'text-indigo-700', bgClass: 'bg-indigo-50 border-indigo-200' },
  TEAM: { label: 'Team', dotClass: 'bg-cyan-600', textClass: 'text-cyan-700', bgClass: 'bg-cyan-50 border-cyan-200' },
  CHAT: { label: 'Chat', dotClass: 'bg-violet-500', textClass: 'text-violet-700', bgClass: 'bg-violet-50 border-violet-200' },
  CALENDAR: { label: 'Calendar', dotClass: 'bg-teal-600', textClass: 'text-teal-700', bgClass: 'bg-teal-50 border-teal-200' },
  MEETING: { label: 'Meeting', dotClass: 'bg-blue-600', textClass: 'text-blue-700', bgClass: 'bg-blue-50 border-blue-200' },
  ORGANIZATION: { label: 'Organization', dotClass: 'bg-emerald-600', textClass: 'text-emerald-700', bgClass: 'bg-emerald-50 border-emerald-200' },
  SYSTEM: { label: 'System', dotClass: 'bg-slate-500', textClass: 'text-slate-600', bgClass: 'bg-slate-100 border-slate-200' },
};

export const PRIORITY_STYLES = {
  URGENT: { label: 'Urgent', textClass: 'text-rose-700 font-semibold' },
  HIGH: { label: 'High', textClass: 'text-amber-700 font-medium' },
  NORMAL: { label: 'Normal', textClass: 'text-slate-500' },
  LOW: { label: 'Low', textClass: 'text-slate-400' },
};

export function getCategoryStyle(category) {
  return CATEGORY_STYLES[String(category || '').toUpperCase()] || CATEGORY_STYLES.SYSTEM;
}

export function getPriorityStyle(priority) {
  return PRIORITY_STYLES[String(priority || '').toUpperCase()] || PRIORITY_STYLES.NORMAL;
}

export function isSafeActionUrl(url) {
  const cleaned = String(url || '').trim();
  if (!cleaned) return false;
  if (cleaned.startsWith('/') && !cleaned.startsWith('//')) return true;
  try {
    const parsed = new URL(cleaned);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatRelativeTime(isoString, nowMs = Date.now()) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.max(0, Math.round((nowMs - date.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function mergeNotificationUnique(existing, incoming) {
  if (!incoming || incoming.id === undefined) return existing;
  const idx = existing.findIndex((item) => item.id === incoming.id);
  if (idx >= 0) {
    const next = existing.slice();
    next[idx] = { ...next[idx], ...incoming };
    return next;
  }
  return [incoming, ...existing];
}

export function buildNotificationWsUrl(actorId = 1) {
  const envBase = import.meta?.env?.VITE_WS_BASE_URL;
  let base;
  if (envBase) {
    base = String(envBase).replace(/\/+$/, '');
  } else if (typeof window !== 'undefined') {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    base = `${protocol}//${window.location.host}`;
  } else {
    base = 'ws://127.0.0.1:3000';
  }
  return `${base}/ws/notifications/?actor_id=${encodeURIComponent(String(actorId || 1))}`;
}
