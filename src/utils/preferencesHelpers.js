/**
 * Pure JavaScript helpers and constants for Phase 13 User Profile,
 * Workspace Preferences, and Customization.
 */

export const THEME_OPTIONS = [
  {
    value: 'light',
    label: 'Light',
    description: 'Clean bright surfaces tuned for daylight clarity.',
  },
  {
    value: 'dark',
    label: 'Dark',
    description: 'Low-glare slate surfaces for extended focus sessions.',
  },
  {
    value: 'system',
    label: 'System',
    description: 'Automatically matches your operating system appearance.',
  },
];

export const DENSITY_OPTIONS = [
  {
    value: 'comfortable',
    label: 'Comfortable',
    description: 'Balanced spacing for readability and scanning.',
  },
  {
    value: 'compact',
    label: 'Compact',
    description: 'Tighter spacing to display more workspace data at once.',
  },
];

/**
 * Only genuinely implemented languages are listed here.
 * Add entries only when complete UI translation catalogs exist.
 */
export const IMPLEMENTED_LANGUAGES = [
  {
    code: 'en',
    label: 'English',
    nativeLabel: 'English (US/Global)',
  },
];

export const DATE_FORMAT_OPTIONS = [
  { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD', example: '2026-12-24' },
  { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY', example: '24/12/2026' },
  { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY', example: '12/24/2026' },
  { value: 'DD MMM YYYY', label: 'DD MMM YYYY', example: '24 Dec 2026' },
];

export const TIME_FORMAT_OPTIONS = [
  { value: '24h', label: '24-hour', example: '14:30' },
  { value: '12h', label: '12-hour', example: '2:30 PM' },
];

export const WORKING_DAY_OPTIONS = [
  { code: 'mon', label: 'Mon', full: 'Monday' },
  { code: 'tue', label: 'Tue', full: 'Tuesday' },
  { code: 'wed', label: 'Wed', full: 'Wednesday' },
  { code: 'thu', label: 'Thu', full: 'Thursday' },
  { code: 'fri', label: 'Fri', full: 'Friday' },
  { code: 'sat', label: 'Sat', full: 'Saturday' },
  { code: 'sun', label: 'Sun', full: 'Sunday' },
];

export const WEEK_START_OPTIONS = [
  { value: 'monday', label: 'Monday' },
  { value: 'sunday', label: 'Sunday' },
  { value: 'saturday', label: 'Saturday' },
];

export const DEFAULT_PREFERENCES = {
  theme: 'light',
  layout_density: 'comfortable',
  sidebar_collapsed: false,
  reduced_motion: false,
  timezone: 'Asia/Kolkata',
  language: 'en',
  date_format: 'YYYY-MM-DD',
  time_format: '24h',
};

export const IMAGE_UPLOAD_CONSTRAINTS = {
  maxBytes: 2 * 1024 * 1024,
  allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp'],
  allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
};

export const COMMON_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Dublin',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Amsterdam',
  'Europe/Zurich',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Australia/Sydney',
  'Pacific/Auckland',
];

export function getAvailableTimezones() {
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.supportedValuesOf === 'function') {
      const supported = Intl.supportedValuesOf('timeZone');
      if (Array.isArray(supported) && supported.length > 0) {
        return Array.from(new Set(['UTC', ...supported]));
      }
    }
  } catch {
    // Fallback below
  }
  return COMMON_TIMEZONES;
}

export function resolveEffectiveTheme(theme = 'light', prefersDark = false) {
  if (theme === 'dark') return 'dark';
  if (theme === 'light') return 'light';
  return prefersDark ? 'dark' : 'light';
}

export function getInitials(name = 'User') {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'TF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function formatDateWithPrefs(
  input,
  { date_format = 'YYYY-MM-DD', timezone = 'UTC' } = {}
) {
  if (!input) return '—';
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '—';

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: safeTimezone(timezone),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const yyyy = map.year;
  const mm = map.month;
  const dd = map.day;

  if (date_format === 'DD/MM/YYYY') return `${dd}/${mm}/${yyyy}`;
  if (date_format === 'MM/DD/YYYY') return `${mm}/${dd}/${yyyy}`;
  if (date_format === 'DD MMM YYYY') {
    const shortMonth = new Intl.DateTimeFormat('en-US', {
      timeZone: safeTimezone(timezone),
      month: 'short',
    }).format(date);
    return `${dd} ${shortMonth} ${yyyy}`;
  }
  return `${yyyy}-${mm}-${dd}`;
}

export function formatTimeWithPrefs(
  input,
  { time_format = '24h', timezone = 'UTC' } = {}
) {
  if (!input) return '—';
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('en-US', {
    timeZone: safeTimezone(timezone),
    hour: '2-digit',
    minute: '2-digit',
    hour12: time_format === '12h',
  }).format(date);
}

function safeTimezone(tz) {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return tz;
  } catch {
    return 'UTC';
  }
}

export function validateImageFileClient(file) {
  if (!file) {
    return 'Please select an image file.';
  }
  const name = String(file.name || '').toLowerCase();
  const hasValidExt = IMAGE_UPLOAD_CONSTRAINTS.allowedExtensions.some((ext) =>
    name.endsWith(ext)
  );
  if (!hasValidExt) {
    return 'Only JPG, JPEG, PNG, and WebP images are supported.';
  }
  if (
    file.type &&
    !IMAGE_UPLOAD_CONSTRAINTS.allowedMimeTypes.includes(String(file.type).toLowerCase())
  ) {
    return 'Unsupported image MIME type. Please upload JPEG, PNG, or WebP.';
  }
  if (file.size > IMAGE_UPLOAD_CONSTRAINTS.maxBytes) {
    return 'Image size must be 2 MB or smaller.';
  }
  return null;
}

export function getCompletionLabel(percentage = 0) {
  const num = Number(percentage) || 0;
  if (num >= 100) return 'Complete';
  if (num >= 75) return 'Almost there';
  if (num >= 50) return 'In progress';
  return 'Needs attention';
}
