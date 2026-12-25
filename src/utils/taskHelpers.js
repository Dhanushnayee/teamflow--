export const TASK_STATUS_OPTIONS = [
  { value: 'backlog', label: 'Backlog' },
  { value: 'todo', label: 'Todo' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'in_review', label: 'In Review' },
  { value: 'done', label: 'Done' },
  { value: 'cancelled', label: 'Cancelled' },
];

export const TASK_PRIORITY_OPTIONS = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

export const TASK_SORT_OPTIONS = [
  { value: '-updated_at', label: 'Recently Updated' },
  { value: 'due_date', label: 'Due Date (Soonest)' },
  { value: '-due_date', label: 'Due Date (Latest)' },
  { value: '-priority', label: 'Priority (Highest)' },
  { value: 'priority', label: 'Priority (Lowest)' },
  { value: 'title', label: 'Title (A–Z)' },
];

export const TASK_STATUS_DOT = {
  backlog: 'bg-slate-400',
  todo: 'bg-sky-500',
  in_progress: 'bg-blue-600',
  in_review: 'bg-amber-500',
  done: 'bg-emerald-500',
  cancelled: 'bg-rose-500',
};

export const TASK_STATUS_TEXT = {
  backlog: 'text-slate-600',
  todo: 'text-sky-700',
  in_progress: 'text-blue-700',
  in_review: 'text-amber-700',
  done: 'text-emerald-700',
  cancelled: 'text-rose-700',
};

export const TASK_STATUS_CHART_COLORS = {
  backlog: '#94A3B8',
  todo: '#0EA5E9',
  in_progress: '#2563EB',
  in_review: '#F59E0B',
  done: '#10B981',
  cancelled: '#F43F5E',
};

export const TASK_PRIORITY_DOT = {
  low: 'bg-slate-400',
  medium: 'bg-blue-500',
  high: 'bg-amber-500',
  critical: 'bg-rose-600',
};

export const TASK_PRIORITY_TEXT = {
  low: 'text-slate-600',
  medium: 'text-blue-700',
  high: 'text-amber-700',
  critical: 'text-rose-700',
};

export const TASK_PRIORITY_CHART_COLORS = {
  low: '#94A3B8',
  medium: '#3B82F6',
  high: '#F59E0B',
  critical: '#E11D48',
};

export const KANBAN_COLUMN_ACCENT = {
  backlog: 'border-t-slate-400',
  todo: 'border-t-sky-500',
  in_progress: 'border-t-blue-600',
  in_review: 'border-t-amber-500',
  done: 'border-t-emerald-500',
  cancelled: 'border-t-rose-500',
};

export const DEMO_ACTOR_ID = 1; // Alex Rivera (TF-1001) during pre-auth phases

export const ALLOWED_UPLOAD_ACCEPT =
  '.pdf,.png,.jpg,.jpeg,.gif,.webp,.txt,.md,.csv,.json,.doc,.docx,.xls,.xlsx,.zip';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export function formatFileSize(bytes) {
  const num = Number(bytes || 0);
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateTaskForm(values) {
  const errors = {};
  if (String(values.title || '').trim().length < 2) {
    errors.title = 'Task title must be at least 2 characters.';
  }
  if (!values.project) {
    errors.project = 'Select an organization project.';
  }
  if (values.start_date && values.due_date && values.due_date < values.start_date) {
    errors.due_date = 'Due date cannot be earlier than start date.';
  }
  if (values.estimated_hours !== '' && values.estimated_hours !== null && values.estimated_hours !== undefined) {
    const est = Number(values.estimated_hours);
    if (!Number.isFinite(est) || est < 0) {
      errors.estimated_hours = 'Estimated hours cannot be negative.';
    }
  }
  if (values.actual_hours !== '' && values.actual_hours !== null && values.actual_hours !== undefined) {
    const act = Number(values.actual_hours);
    if (!Number.isFinite(act) || act < 0) {
      errors.actual_hours = 'Actual hours cannot be negative.';
    }
  }
  return errors;
}
