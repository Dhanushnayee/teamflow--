export const INTEGRATION_STATUS_META = {
  connected: {
    label: 'Connected',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
  },
  disconnected: {
    label: 'Disconnected',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    dotClass: 'bg-slate-400',
  },
  not_configured: {
    label: 'Setup Required',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  error: {
    label: 'Connection Error',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
};

export const DELIVERY_STATUS_META = {
  delivered: {
    label: 'Delivered',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  failed: {
    label: 'Failed',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  pending: {
    label: 'Pending',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

export const WEBHOOK_EVENTS = [
  { id: 'task.created', label: 'Task Created', group: 'Tasks' },
  { id: 'task.updated', label: 'Task Updated', group: 'Tasks' },
  { id: 'task.completed', label: 'Task Completed', group: 'Tasks' },
  { id: 'task.assigned', label: 'Task Assigned', group: 'Tasks' },
  { id: 'project.created', label: 'Project Created', group: 'Projects' },
  { id: 'project.updated', label: 'Project Updated', group: 'Projects' },
  { id: 'meeting.created', label: 'Meeting Created', group: 'Meetings' },
  { id: 'meeting.updated', label: 'Meeting Updated', group: 'Meetings' },
  { id: 'meeting.cancelled', label: 'Meeting Cancelled', group: 'Meetings' },
  { id: 'file.uploaded', label: 'File Uploaded', group: 'Documents' },
  { id: 'decision.approved', label: 'Decision Approved', group: 'Meetings' },
];

export const PROVIDER_SHORT_LABELS = {
  google_calendar: 'Google Calendar',
  gmail: 'Gmail',
  slack: 'Slack',
  microsoft_teams: 'Microsoft Teams',
  github: 'GitHub',
  google_drive: 'Google Drive',
  onedrive: 'OneDrive',
  webhooks: 'Webhooks',
};

export function getStatusMeta(status) {
  return INTEGRATION_STATUS_META[status] || INTEGRATION_STATUS_META.disconnected;
}

export function getDeliveryStatusMeta(status) {
  return DELIVERY_STATUS_META[status] || DELIVERY_STATUS_META.pending;
}

export function isTrustedOAuthOrigin(origin) {
  if (typeof window === 'undefined') return false;
  return origin === window.location.origin;
}

export function formatTimestamp(value) {
  if (!value) return 'Never';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function extractIntegrationError(err, fallback = 'Integration request failed.') {
  const data = err?.response?.data;
  if (typeof data?.message === 'string' && data.message.trim()) return data.message.trim();
  if (typeof data?.error === 'string' && data.error.trim()) return data.error.trim();
  if (typeof err?.message === 'string' && err.message.trim()) return err.message.trim();
  return fallback;
}

export function filterIntegrations(items = [], { category = 'all', status = 'all', query = '' } = {}) {
  const needle = String(query || '').trim().toLowerCase();
  return items.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (status !== 'all' && item.status !== status) return false;
    if (!needle) return true;
    const hay = `${item.name || item.provider_name || ''} ${item.provider || ''} ${item.description || ''} ${item.category || ''}`.toLowerCase();
    return hay.includes(needle);
  });
}

export function validateWebhookClientUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return 'Destination URL is required.';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return 'Webhook destination must use https://.';
    }
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host.endsWith('.local')) {
      return 'Webhook destination cannot target a local or internal host.';
    }
    return '';
  } catch {
    return 'Enter a valid https:// URL.';
  }
}

export function isSafeExternalLink(rawUrl) {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(String(rawUrl));
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
