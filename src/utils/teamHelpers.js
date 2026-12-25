export const TEAM_STATUS_OPTIONS = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'archived', label: 'Archived' },
];

export const TEAM_MEMBER_ROLE_OPTIONS = [
  { value: 'team_leader', label: 'Team Leader' },
  { value: 'senior_member', label: 'Senior Member' },
  { value: 'member', label: 'Member' },
  { value: 'contributor', label: 'Contributor' },
];

export const TEAM_SORT_OPTIONS = [
  { value: 'name', label: 'Name (A–Z)' },
  { value: '-name', label: 'Name (Z–A)' },
  { value: '-member_count', label: 'Most Members' },
  { value: 'member_count', label: 'Fewest Members' },
  { value: '-created_at', label: 'Newest Created' },
  { value: 'created_at', label: 'Oldest Created' },
  { value: 'department', label: 'Department (A–Z)' },
];

export const TEAM_STATUS_DOT = {
  active: 'bg-emerald-500',
  inactive: 'bg-amber-500',
  archived: 'bg-slate-400',
};

export const TEAM_STATUS_TEXT = {
  active: 'text-emerald-700',
  inactive: 'text-amber-700',
  archived: 'text-slate-600',
};

export function safeAvatarUrl(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return '';
}

export function validateTeamForm(values) {
  const errors = {};
  if (!String(values.name || '').trim() || String(values.name).trim().length < 2) {
    errors.name = 'Team name must be at least 2 characters.';
  }
  if (!String(values.department || '').trim()) {
    errors.department = 'Department is required.';
  }
  const avatar = String(values.avatar || '').trim();
  if (avatar && !/^(https?:\/\/|\/)/i.test(avatar)) {
    errors.avatar = 'Avatar URL must start with http://, https://, or /.';
  }
  if (!['active', 'inactive', 'archived'].includes(values.status)) {
    errors.status = 'Select a valid team status.';
  }
  return errors;
}

export function getTeamMemberRoleLabel(role) {
  const match = TEAM_MEMBER_ROLE_OPTIONS.find((item) => item.value === role);
  return match ? match.label : role;
}
