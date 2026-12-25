export const PROJECT_STATUS_OPTIONS = [
  { value: 'planning', label: 'Planning' },
  { value: 'active', label: 'Active' },
  { value: 'on_hold', label: 'On Hold' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

export const PROJECT_PRIORITY_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

export const PROJECT_MEMBER_ROLE_OPTIONS = [
  { value: 'project_manager', label: 'Project Manager' },
  { value: 'lead', label: 'Lead' },
  { value: 'contributor', label: 'Contributor' },
  { value: 'viewer', label: 'Viewer' },
];

export const MILESTONE_STATUS_OPTIONS = [
  { value: 'not_started', label: 'Not Started' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'delayed', label: 'Delayed' },
];

export const PROJECT_SORT_OPTIONS = [
  { value: '-created_at', label: 'Newest Created' },
  { value: 'created_at', label: 'Oldest Created' },
  { value: 'end_date', label: 'Nearest Deadline' },
  { value: '-end_date', label: 'Furthest Deadline' },
  { value: 'name', label: 'Name (A–Z)' },
  { value: '-name', label: 'Name (Z–A)' },
  { value: 'project_key', label: 'Key (A–Z)' },
];

export const PROJECT_STATUS_DOT = {
  planning: 'bg-slate-400',
  active: 'bg-emerald-500',
  on_hold: 'bg-amber-500',
  completed: 'bg-blue-600',
  cancelled: 'bg-rose-500',
};

export const PROJECT_STATUS_TEXT = {
  planning: 'text-slate-600',
  active: 'text-emerald-700',
  on_hold: 'text-amber-700',
  completed: 'text-blue-700',
  cancelled: 'text-rose-700',
};

export const PROJECT_PRIORITY_TEXT = {
  low: 'text-slate-600',
  medium: 'text-blue-700',
  high: 'text-amber-700',
  critical: 'text-rose-700',
};

export const PROJECT_PRIORITY_DOT = {
  low: 'bg-slate-400',
  medium: 'bg-blue-500',
  high: 'bg-amber-500',
  critical: 'bg-rose-600',
};

export const MILESTONE_STATUS_DOT = {
  not_started: 'bg-slate-400',
  in_progress: 'bg-blue-500',
  completed: 'bg-emerald-500',
  delayed: 'bg-rose-500',
};

export const MILESTONE_STATUS_TEXT = {
  not_started: 'text-slate-600',
  in_progress: 'text-blue-700',
  completed: 'text-emerald-700',
  delayed: 'text-rose-700',
};

export const PROJECT_STATUS_CHART_COLORS = {
  planning: '#64748B',
  active: '#10B981',
  on_hold: '#F59E0B',
  completed: '#2563EB',
  cancelled: '#F43F5E',
};

export const PROJECT_PRIORITY_CHART_COLORS = {
  low: '#94A3B8',
  medium: '#3B82F6',
  high: '#F59E0B',
  critical: '#E11D48',
};

export function safeLogoUrl(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return '';
}

export function formatCurrency(amount) {
  if (amount === null || amount === undefined || amount === '') return '—';
  const num = Number(amount);
  if (!Number.isFinite(num)) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatShortDate(dateStr) {
  if (!dateStr) return '—';
  const raw = String(dateStr).slice(0, 10);
  const parsed = new Date(`${raw}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function validateProjectForm(values) {
  const errors = {};
  const name = String(values.name || '').trim();
  if (name.length < 2) {
    errors.name = 'Project name must be at least 2 characters.';
  }

  const key = String(values.project_key || '').trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]{1,19}$/.test(key)) {
    errors.project_key =
      'Key must be 2–20 uppercase characters (letters, numbers, hyphens, underscores).';
  }

  if (!String(values.start_date || '').trim()) {
    errors.start_date = 'Start date is required.';
  }

  if (values.start_date && values.end_date && values.end_date < values.start_date) {
    errors.end_date = 'End date must be on or after the start date.';
  }

  const budgetRaw = String(values.budget ?? '').trim();
  if (budgetRaw !== '') {
    const parsedBudget = Number(budgetRaw);
    if (!Number.isFinite(parsedBudget) || parsedBudget < 0) {
      errors.budget = 'Budget must be a non-negative number.';
    }
  }

  const logo = String(values.logo || '').trim();
  if (logo && !/^(https?:\/\/|\/)/i.test(logo)) {
    errors.logo = 'Logo URL must start with http://, https://, or /.';
  }

  return errors;
}

export function validateMilestoneForm(values) {
  const errors = {};
  if (String(values.title || '').trim().length < 2) {
    errors.title = 'Milestone title must be at least 2 characters.';
  }
  if (!String(values.due_date || '').trim()) {
    errors.due_date = 'Due date is required.';
  }
  if (!['not_started', 'in_progress', 'completed', 'delayed'].includes(values.status)) {
    errors.status = 'Select a valid status.';
  }
  return errors;
}
