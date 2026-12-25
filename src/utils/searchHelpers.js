export const SEARCH_CATEGORY_TABS = [
  { id: 'all', label: 'All' },
  { id: 'projects', label: 'Projects' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'teams', label: 'Teams' },
  { id: 'employees', label: 'Employees' },
  { id: 'messages', label: 'Messages' },
  { id: 'meetings', label: 'Meetings' },
  { id: 'files', label: 'Files' },
];

export const SEARCH_SUB_LINKS = [
  { id: 'global', label: 'Global Search', path: '/search' },
  { id: 'tasks', label: 'Task Filters', path: '/search/tasks' },
  { id: 'projects', label: 'Project Filters', path: '/search/projects' },
  { id: 'employees', label: 'Employee & Team Filters', path: '/search/employees' },
  { id: 'saved', label: 'Saved Searches', path: '/search/saved' },
];

export const CATEGORY_LABELS = {
  projects: 'Projects',
  tasks: 'Tasks',
  teams: 'Teams',
  employees: 'Employees',
  organizations: 'Organizations',
  conversations: 'Conversations',
  messages: 'Messages',
  meetings: 'Meetings & Events',
  files: 'Files',
  notifications: 'Notifications',
  activity: 'Activity',
};

export const SORT_OPTIONS_BY_CATEGORY = {
  all: [{ value: 'relevance', label: 'Relevance' }],
  projects: [
    { value: 'relevance', label: 'Recent' },
    { value: 'name', label: 'Project Name' },
    { value: 'created_at', label: 'Created Date' },
    { value: 'deadline', label: 'Deadline' },
    { value: 'priority', label: 'Priority' },
    { value: 'progress', label: 'Progress' },
  ],
  tasks: [
    { value: 'relevance', label: 'Recent' },
    { value: 'title', label: 'Title' },
    { value: 'due_date', label: 'Due Date' },
    { value: 'priority', label: 'Priority' },
    { value: 'status', label: 'Status' },
    { value: 'created_at', label: 'Created Date' },
  ],
  teams: [
    { value: 'relevance', label: 'Name' },
    { value: 'member_count', label: 'Team Size' },
    { value: 'created_at', label: 'Created Date' },
  ],
  employees: [
    { value: 'full_name', label: 'Name' },
    { value: 'joined_at', label: 'Joining Date' },
    { value: 'department', label: 'Department' },
    { value: 'role', label: 'Role' },
  ],
  messages: [{ value: 'created_at', label: 'Newest First' }],
  meetings: [{ value: 'start_datetime', label: 'Event Date' }],
  files: [
    { value: 'uploaded_at', label: 'Upload Date' },
    { value: 'original_filename', label: 'Filename' },
    { value: 'file_size', label: 'File Size' },
  ],
};

/**
 * Split text into plain and highlighted segments without injecting raw HTML.
 */
export function splitHighlightParts(text, query) {
  const source = String(text ?? '');
  const trimmed = String(query ?? '').trim();
  if (!trimmed || !source) {
    return [{ text: source, match: false }];
  }
  const lowerSrc = source.toLowerCase();
  const lowerQ = trimmed.toLowerCase();
  const parts = [];
  let cursor = 0;

  while (cursor < source.length) {
    const idx = lowerSrc.indexOf(lowerQ, cursor);
    if (idx === -1) {
      parts.push({ text: source.slice(cursor), match: false });
      break;
    }
    if (idx > cursor) {
      parts.push({ text: source.slice(cursor, idx), match: false });
    }
    parts.push({ text: source.slice(idx, idx + trimmed.length), match: true });
    cursor = idx + trimmed.length;
  }
  return parts;
}

export function cleanSearchParams(params = {}) {
  const out = {};
  for (const [key, val] of Object.entries(params)) {
    if (val === null || val === undefined || val === '' || val === 'all') continue;
    if (Array.isArray(val)) {
      if (val.length) out[key] = val.join(',');
      continue;
    }
    out[key] = val;
  }
  return out;
}

export function flattenSuggestionItems(suggestions = {}) {
  const items = [];
  for (const [category, list] of Object.entries(suggestions)) {
    for (const item of list || []) {
      items.push({ ...item, type: item.type || category });
    }
  }
  return items;
}

export function buildSearchChipList(filters = {}) {
  return Object.entries(filters)
    .filter(([, val]) => val !== null && val !== undefined && val !== '' && val !== 'all' && (!Array.isArray(val) || val.length > 0))
    .map(([key, val]) => ({
      key,
      label: key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      value: Array.isArray(val) ? val.join(', ') : String(val),
    }));
}

export function formatShortTimestamp(iso) {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return String(iso).slice(0, 10);
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatBytes(bytes) {
  const num = Number(bytes) || 0;
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}
