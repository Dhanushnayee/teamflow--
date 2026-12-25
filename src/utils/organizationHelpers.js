export const ROLE_OPTIONS = [
  { value: 'organization_admin', label: 'Organization Admin' },
  { value: 'project_manager', label: 'Project Manager' },
  { value: 'team_leader', label: 'Team Leader' },
  { value: 'employee', label: 'Employee' },
];

export const MEMBERSHIP_STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'on_leave', label: 'On Leave' },
  { value: 'inactive', label: 'Inactive' },
];

export const ORGANIZATION_STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'suspended', label: 'Suspended' },
];

export const COMPANY_SIZE_OPTIONS = [
  '1-10',
  '11-50',
  '51-200',
  '201-500',
  '501-1000',
  '1000+',
];

export const TIMEZONE_OPTIONS = [
  'UTC',
  'Asia/Kolkata',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
];

export const DATE_FORMAT_OPTIONS = [
  'YYYY-MM-DD',
  'DD/MM/YYYY',
  'MM/DD/YYYY',
  'MMM D, YYYY',
];

export const LANGUAGE_OPTIONS = [
  { value: 'en', label: 'English' },
  { value: 'te', label: 'Telugu' },
  { value: 'hi', label: 'Hindi' },
  { value: 'es', label: 'Spanish' },
];

export const ROLE_LABEL_MAP = ROLE_OPTIONS.reduce((acc, opt) => {
  acc[opt.value] = opt.label;
  return acc;
}, {});

export function getInitials(name = '') {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'OR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function formatReadableDate(isoValue) {
  if (!isoValue) return '—';
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(isoValue)
    ? `${isoValue}T00:00:00`
    : isoValue;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return isoValue;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatRelativeTimestamp(isoValue) {
  if (!isoValue) return '—';
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) return isoValue;
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function validateOrganizationForm(values) {
  const errors = {};
  if (!String(values.name || '').trim() || String(values.name).trim().length < 2) {
    errors.name = 'Organization name must be at least 2 characters.';
  }
  const email = String(values.email || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Enter a valid company email address.';
  }
  const website = String(values.website || '').trim();
  if (website && !/^https?:\/\//i.test(website)) {
    errors.website = 'Website must start with http:// or https://.';
  }
  const logo = String(values.logo || '').trim();
  if (logo && !/^(https?:\/\/|\/)/i.test(logo)) {
    errors.logo = 'Logo URL must start with http://, https://, or /.';
  }
  return errors;
}

export function validateEmployeeForm(values) {
  const errors = {};
  if (!String(values.employee_id || '').trim() || String(values.employee_id).trim().length < 2) {
    errors.employee_id = 'Employee ID is required (min 2 characters).';
  }
  if (!String(values.full_name || '').trim() || String(values.full_name).trim().length < 2) {
    errors.full_name = 'Full name is required (min 2 characters).';
  }
  const email = String(values.email || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Enter a valid work email address.';
  }
  if (!String(values.job_title || '').trim()) {
    errors.job_title = 'Job title is required.';
  }
  if (!String(values.department || '').trim()) {
    errors.department = 'Department is required.';
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(values.joined_at || '').trim())) {
    errors.joined_at = 'Select a valid joining date.';
  }
  return errors;
}
