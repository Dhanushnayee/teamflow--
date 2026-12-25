export const ANALYTICS_TABS = [
  { id: 'overview', label: 'Overview', path: '/analytics' },
  { id: 'projects', label: 'Projects', path: '/analytics/projects' },
  { id: 'tasks', label: 'Tasks', path: '/analytics/tasks' },
  { id: 'teams', label: 'Teams', path: '/analytics/teams' },
  { id: 'employees', label: 'Employees', path: '/analytics/employees' },
  { id: 'workload', label: 'Workload', path: '/analytics/workload' },
  { id: 'time', label: 'Time & Deadlines', path: '/analytics/time-tracking' },
  { id: 'activity', label: 'Activity', path: '/analytics/activity' },
  { id: 'reports', label: 'Reports', path: '/reports' },
];

export const REPORT_TYPE_OPTIONS = [
  { value: 'project_performance', label: 'Project Performance Report', description: 'Status, task & milestone progress, deadline health.' },
  { value: 'task_completion', label: 'Task Completion Report', description: 'Completed tasks with assignees and logged hours.' },
  { value: 'team_performance', label: 'Team Performance Report', description: 'Members, active load, completions, and overdue count.' },
  { value: 'employee_workload', label: 'Employee Workload Report', description: 'Per-employee capacity classification (manager/admin).' },
  { value: 'overdue_tasks', label: 'Overdue Task Report', description: 'Open tasks past their due date across projects.' },
  { value: 'time_tracking', label: 'Time Tracking Report', description: 'Estimated vs actual hours variance (manager/admin).' },
  { value: 'organization_summary', label: 'Organization Summary Report', description: 'Executive KPI snapshot (manager/admin).' },
];

export const CHART_COLORS = {
  blue: '#2563EB',
  indigo: '#4F46E5',
  emerald: '#059669',
  amber: '#D97706',
  rose: '#DC2626',
  slate: '#64748B',
  violet: '#7C3AED',
  cyan: '#0891B2',
};

export const STATUS_COLORS = {
  backlog: '#94A3B8',
  todo: '#64748B',
  in_progress: '#2563EB',
  in_review: '#7C3AED',
  done: '#059669',
  cancelled: '#DC2626',
  planning: '#64748B',
  active: '#2563EB',
  on_hold: '#D97706',
  completed: '#059669',
};

export const PRIORITY_COLORS = {
  low: '#94A3B8',
  medium: '#2563EB',
  high: '#D97706',
  critical: '#DC2626',
};

export const WORKLOAD_BADGE_STYLES = {
  overloaded: {
    label: 'Overloaded',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  balanced: {
    label: 'Balanced',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  underutilized: {
    label: 'Underutilized',
    className: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  insufficient_data: {
    label: 'Insufficient Data',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

export function formatMetricValue(value, suffix = '') {
  if (value === null || value === undefined || value === '') return '—';
  const num = Number(value);
  if (!Number.isFinite(num)) return String(value);
  const formatted = Number.isInteger(num)
    ? num.toLocaleString()
    : num.toLocaleString(undefined, { maximumFractionDigits: 1 });
  return `${formatted}${suffix}`;
}

export function formatFileBytes(bytes) {
  const num = Number(bytes) || 0;
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function humanizeKey(value) {
  return String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function buildQueryParams(filters = {}) {
  const params = {};
  for (const [key, val] of Object.entries(filters)) {
    if (val === null || val === undefined || val === '' || val === 'all') continue;
    params[key] = val;
  }
  return params;
}
