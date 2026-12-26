export const ROLE_RANK = {
  guest: 10,
  employee: 20,
  team_leader: 30,
  manager: 40,
  project_manager: 40,
  organization_admin: 50,
  organization_owner: 60,
  super_admin: 70,
};

export const ROLE_LABELS = {
  super_admin: 'Super Admin',
  organization_owner: 'Organization Owner',
  organization_admin: 'Organization Admin',
  manager: 'Manager',
  project_manager: 'Project Manager',
  team_leader: 'Team Leader',
  employee: 'Employee',
  guest: 'Guest / Viewer',
};

export function roleAtLeast(userRole, minRole) {
  return (ROLE_RANK[userRole] || 0) >= (ROLE_RANK[minRole] || 999);
}

export function hasAnyRole(userRole, allowedRoles = []) {
  if (!Array.isArray(allowedRoles) || allowedRoles.length === 0) return true;
  return allowedRoles.includes(userRole);
}

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

export function isValidUsername(username) {
  return /^[a-zA-Z0-9._-]{3,32}$/.test(String(username || '').trim());
}

export function evaluatePasswordStrength(password) {
  const value = String(password || '');
  const checks = {
    length: value.length >= 8,
    uppercase: /[A-Z]/.test(value),
    lowercase: /[a-z]/.test(value),
    number: /[0-9]/.test(value),
    special: /[^A-Za-z0-9]/.test(value),
  };
  const passed = Object.values(checks).filter(Boolean).length;
  let score = 0;
  let label = 'Too weak';
  let color = 'bg-slate-200';
  let textColor = 'text-slate-500';

  if (value.length === 0) {
    return { score: 0, passed: 0, label: 'Enter a password', color: 'bg-slate-200', textColor: 'text-slate-500', checks, isStrong: false };
  }
  if (passed <= 2) {
    score = 1;
    label = 'Weak';
    color = 'bg-rose-500';
    textColor = 'text-rose-600';
  } else if (passed === 3) {
    score = 2;
    label = 'Fair';
    color = 'bg-amber-500';
    textColor = 'text-amber-600';
  } else if (passed === 4) {
    score = 3;
    label = 'Good';
    color = 'bg-blue-500';
    textColor = 'text-blue-600';
  } else {
    score = 4;
    label = 'Strong';
    color = 'bg-emerald-500';
    textColor = 'text-emerald-600';
  }

  return {
    score,
    passed,
    label,
    color,
    textColor,
    checks,
    isStrong: passed === 5,
  };
}

/**
 * Prevents open redirects after login — only permits relative same-origin paths.
 */
export function getSafeRedirectPath(target, fallback = '/') {
  const raw = String(target || '').trim();
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) {
    return fallback;
  }
  // Prevent redirect loops back into auth entry screens
  if (
    raw === '/login' ||
    raw === '/signup' ||
    raw.startsWith('/login?') ||
    raw.startsWith('/signup?') ||
    raw.startsWith('/forgot-password') ||
    raw.startsWith('/reset-password') ||
    raw.startsWith('/verify-email')
  ) {
    return fallback;
  }
  return raw;
}

export function extractAuthError(error, fallback = 'Authentication request failed.') {
  const data = error?.response?.data;
  if (data?.message) {
    return String(data.message);
  }
  if (data?.detail) {
    return String(data.detail);
  }
  if (data && typeof data === 'object') {
    const source = data.errors && typeof data.errors === 'object' ? data.errors : data;
    if (Array.isArray(source.non_field_errors) && source.non_field_errors.length > 0) {
      return String(source.non_field_errors[0]);
    }
    if (typeof source.non_field_errors === 'string' && source.non_field_errors.trim()) {
      return source.non_field_errors.trim();
    }
    for (const [key, val] of Object.entries(source)) {
      if (
        key === 'status' ||
        key === 'code' ||
        key === 'request_id' ||
        key === 'errors' ||
        key === 'detail' ||
        key === 'message'
      ) {
        continue;
      }
      if (Array.isArray(val) && val.length > 0) {
        return String(val[0]);
      }
      if (typeof val === 'string' && val.trim()) {
        return val.trim();
      }
    }
  }
  if (error?.code === 'ECONNABORTED') {
    return 'Request timed out. Please try again.';
  }
  if (!error?.response) {
    return 'Unable to reach the server. Please check your connection.';
  }
  return fallback;
}

export function extractAuthFieldErrors(error) {
  const data = error?.response?.data;
  if (!data || typeof data !== 'object') return {};
  const source = data.errors && typeof data.errors === 'object' ? data.errors : data;
  const result = {};
  for (const [key, val] of Object.entries(source)) {
    if (
      key === 'status' ||
      key === 'message' ||
      key === 'code' ||
      key === 'request_id' ||
      key === 'detail' ||
      key === 'non_field_errors'
    ) {
      continue;
    }
    if (Array.isArray(val) && val.length > 0) result[key] = String(val[0]);
    else if (typeof val === 'string' && val.trim()) result[key] = val.trim();
  }
  return result;
}
