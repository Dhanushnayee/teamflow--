import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApiError } from './organizationsStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_DATA_FILE = path.resolve(__dirname, '..', 'data', 'preferences.store.json');
const DEFAULT_MEDIA_ROOT = path.resolve(__dirname, '..', 'data', 'media');

export const MAX_IMAGE_BYTES = Number(process.env.PROFILE_IMAGE_MAX_BYTES || 2 * 1024 * 1024);

export const ALLOWED_THEMES = ['light', 'dark', 'system'];
export const ALLOWED_DENSITIES = ['comfortable', 'compact'];
export const ALLOWED_DATE_FORMATS = ['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY', 'DD MMM YYYY'];
export const ALLOWED_TIME_FORMATS = ['12h', '24h'];
export const ALLOWED_LANGUAGES = ['en'];
export const ALLOWED_DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const ALLOWED_WEEK_STARTS = ['sunday', 'monday', 'saturday'];

const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const EXT_TO_MIME = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};
const MIME_TO_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const VALID_TIMEZONES = (() => {
  try {
    if (typeof Intl.supportedValuesOf === 'function') {
      const list = Intl.supportedValuesOf('timeZone');
      if (Array.isArray(list) && list.length > 0) {
        return new Set(['UTC', ...list]);
      }
    }
  } catch {
    // Fallback below
  }
  return new Set([
    'UTC',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'Europe/London',
    'Europe/Berlin',
    'Europe/Paris',
    'Asia/Kolkata',
    'Asia/Singapore',
    'Asia/Tokyo',
    'Australia/Sydney',
  ]);
})();

function defaultUserPreference() {
  return {
    theme: 'light',
    layout_density: 'comfortable',
    sidebar_collapsed: false,
    reduced_motion: false,
    timezone: 'Asia/Kolkata',
    language: 'en',
    date_format: 'YYYY-MM-DD',
    time_format: '24h',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

function defaultProfileExtension() {
  return {
    bio: '',
    location: '',
    phone: '',
    avatar_file: null,
    avatar_mime: null,
    updated_at: new Date().toISOString(),
  };
}

function defaultWorkspacePreference(org = null) {
  return {
    working_days: ['mon', 'tue', 'wed', 'thu', 'fri'],
    work_start_time: '09:00',
    work_end_time: '18:00',
    week_starts_on: 'monday',
    default_date_format: org?.date_format || 'YYYY-MM-DD',
    default_theme: 'light',
    logo_file: null,
    logo_mime: null,
    updated_at: new Date().toISOString(),
  };
}

export const DEFAULT_WORKSPACE_LAYOUT = {
  show_pinned_projects: true,
  show_focus: true,
  show_schedule: true,
  show_recent_updates: true,
  show_recent_items: true,
  focus_default_tab: 'all',
  compact_cards: false,
};

const MAX_PINNED_PROJECTS = 12;
const MAX_RECENT_ITEMS = 10;

function defaultUserWorkspacePref() {
  const now = new Date().toISOString();
  return {
    pinned_project_ids: [],
    recent_projects: [],
    recent_tasks: [],
    layout_preferences: { ...DEFAULT_WORKSPACE_LAYOUT },
    created_at: now,
    updated_at: now,
  };
}

function buildSeedState() {
  const now = new Date().toISOString();
  return {
    profiles: {
      '1': {
        bio: 'Leading cross-functional delivery operations and engineering enablement across TeamFlow.',
        location: 'Hyderabad, India',
        phone: '+91 98480 10001',
        avatar_file: null,
        avatar_mime: null,
        updated_at: now,
      },
    },
    preferences: {
      '1': {
        theme: 'light',
        layout_density: 'comfortable',
        sidebar_collapsed: false,
        reduced_motion: false,
        timezone: 'Asia/Kolkata',
        language: 'en',
        date_format: 'YYYY-MM-DD',
        time_format: '24h',
        created_at: now,
        updated_at: now,
      },
    },
    workspaces: {
      '1': {
        working_days: ['mon', 'tue', 'wed', 'thu', 'fri'],
        work_start_time: '09:00',
        work_end_time: '18:00',
        week_starts_on: 'monday',
        default_date_format: 'YYYY-MM-DD',
        default_theme: 'light',
        logo_file: null,
        logo_mime: null,
        updated_at: now,
      },
    },
    userWorkspaces: {},
  };
}

export function detectImageMimeFromBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export function validateImageBuffer({ buffer, filename = '', contentType = '' }) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new ApiError(400, 'Please select a valid image file.', {
      file: 'Image file is required.',
    });
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    const maxMb = Math.round((MAX_IMAGE_BYTES / (1024 * 1024)) * 10) / 10;
    throw new ApiError(400, `Image size must not exceed ${maxMb} MB.`, {
      file: `Image size must not exceed ${maxMb} MB.`,
    });
  }

  const safeName = path.basename(String(filename || 'upload.png'));
  const ext = path.extname(safeName).toLowerCase();
  if (ext && !ALLOWED_IMAGE_EXTS.has(ext)) {
    throw new ApiError(400, 'Allowed image formats are JPG, JPEG, PNG, and WebP.', {
      file: 'Allowed image formats are JPG, JPEG, PNG, and WebP.',
    });
  }

  const normalizedMime = String(contentType || '').split(';')[0].trim().toLowerCase();
  if (normalizedMime && !ALLOWED_IMAGE_MIMES.has(normalizedMime)) {
    throw new ApiError(400, 'Unsupported image content type. Use JPEG, PNG, or WebP.', {
      file: 'Unsupported image content type.',
    });
  }

  const detectedMime = detectImageMimeFromBytes(buffer);
  if (!detectedMime) {
    throw new ApiError(400, 'File content is not a valid JPEG, PNG, or WebP image.', {
      file: 'Invalid image signature (magic bytes check failed).',
    });
  }

  if (normalizedMime && normalizedMime !== detectedMime) {
    throw new ApiError(400, 'Uploaded MIME type does not match the image file content.', {
      file: 'MIME type mismatch.',
    });
  }

  if (ext && EXT_TO_MIME[ext] && EXT_TO_MIME[ext] !== detectedMime) {
    throw new ApiError(400, 'File extension does not match the image file content.', {
      file: 'File extension mismatch.',
    });
  }

  return {
    mime: detectedMime,
    ext: MIME_TO_EXT[detectedMime] || '.png',
  };
}

function isValidTimeString(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value || '').trim());
}

function isValidTimezone(value) {
  const tz = String(value || '').trim();
  if (!tz) return false;
  if (VALID_TIMEZONES.has(tz)) return true;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function computeProfileCompletion(member, ext) {
  const checks = [
    Boolean(member?.full_name),
    Boolean(member?.email),
    Boolean(ext?.phone || member?.phone),
    Boolean(member?.job_title),
    Boolean(member?.department),
    Boolean(ext?.bio),
    Boolean(ext?.location),
    Boolean(ext?.avatar_file),
  ];
  const filled = checks.filter(Boolean).length;
  return Math.round((filled / checks.length) * 100);
}

function resolveConfinedPath(baseDir, filename) {
  if (!filename || typeof filename !== 'string') return null;
  const safeName = path.basename(filename);
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, safeName);
  if (
    resolvedTarget !== resolvedBase &&
    resolvedTarget.startsWith(resolvedBase + path.sep)
  ) {
    return resolvedTarget;
  }
  return null;
}

export function createPreferencesStore(
  organizationsStore,
  teamsStore = null,
  projectsStore = null,
  tasksStore = null,
  notificationsStore = null,
  { filePath = DEFAULT_DATA_FILE, mediaRoot = DEFAULT_MEDIA_ROOT, persist = true } = {}
) {
  const avatarsDir = path.resolve(mediaRoot, 'avatars');
  const logosDir = path.resolve(mediaRoot, 'org_logos');

  function load() {
    if (persist && fs.existsSync(filePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (parsed && typeof parsed === 'object') {
          return {
            profiles: parsed.profiles || {},
            preferences: parsed.preferences || {},
            workspaces: parsed.workspaces || {},
            userWorkspaces: parsed.userWorkspaces || {},
          };
        }
      } catch {
        // Fallback to seed state
      }
    }
    const seeded = buildSeedState();
    if (persist) {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, JSON.stringify(seeded, null, 2), 'utf8');
    }
    return seeded;
  }

  let state = load();

  function save() {
    if (!persist) return;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf8');
  }

  function ensureProfileExt(actorId) {
    const key = String(actorId);
    if (!state.profiles[key]) {
      state.profiles[key] = defaultProfileExtension();
    }
    return state.profiles[key];
  }

  function ensureUserPrefs(actorId) {
    const key = String(actorId);
    if (!state.preferences[key]) {
      state.preferences[key] = defaultUserPreference();
    }
    return state.preferences[key];
  }

  function ensureWorkspacePrefs(org) {
    const key = String(org.id);
    if (!state.workspaces[key]) {
      state.workspaces[key] = defaultWorkspacePreference(org);
    }
    return state.workspaces[key];
  }

  function ensureUserWorkspacePrefs(actorId) {
    const key = String(actorId);
    if (!state.userWorkspaces) state.userWorkspaces = {};
    if (!state.userWorkspaces[key]) {
      state.userWorkspaces[key] = defaultUserWorkspacePref();
    }
    const entry = state.userWorkspaces[key];
    if (!Array.isArray(entry.pinned_project_ids)) entry.pinned_project_ids = [];
    if (!Array.isArray(entry.recent_projects)) entry.recent_projects = [];
    if (!Array.isArray(entry.recent_tasks)) entry.recent_tasks = [];
    entry.layout_preferences = {
      ...DEFAULT_WORKSPACE_LAYOUT,
      ...(entry.layout_preferences || {}),
    };
    return entry;
  }

  function assertProjectInActorOrg(actor, projectId) {
    const numericId = Number(projectId);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      throw new ApiError(400, 'A valid project ID is required.');
    }
    if (!projectsStore || typeof projectsStore.getProject !== 'function') {
      return numericId;
    }
    const project = projectsStore.getProject(numericId);
    if (project.organization !== actor.organization) {
      throw new ApiError(403, 'You cannot access or pin a project from another organization.');
    }
    return project.id;
  }

  function assertTaskInActorOrg(actor, taskId) {
    const numericId = Number(taskId);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      throw new ApiError(400, 'A valid task ID is required.');
    }
    if (!tasksStore || typeof tasksStore.getTask !== 'function') {
      return numericId;
    }
    const task = tasksStore.getTask(numericId);
    if (task.organization !== actor.organization) {
      throw new ApiError(403, 'You cannot access a task from another organization.');
    }
    return task.id;
  }

  function serializeUserWorkspace(actor) {
    const entry = ensureUserWorkspacePrefs(actor.id);
    // Filter out any deleted or cross-org projects cleanly on read
    let allowedProjectIds = null;
    if (projectsStore && typeof projectsStore.getRawProjectsByOrganization === 'function') {
      try {
        const orgProjects = projectsStore.getRawProjectsByOrganization(actor.organization) || [];
        allowedProjectIds = new Set(orgProjects.map((p) => Number(p.id)));
      } catch {
        allowedProjectIds = null;
      }
    }

    const pinnedIds = entry.pinned_project_ids.filter((id) =>
      allowedProjectIds ? allowedProjectIds.has(Number(id)) : true
    );
    const recentProjects = entry.recent_projects.filter((item) =>
      allowedProjectIds ? allowedProjectIds.has(Number(item.id)) : true
    );

    return {
      user_id: actor.id,
      organization_id: actor.organization,
      pinned_project_ids: pinnedIds,
      recent_projects: recentProjects,
      recent_tasks: [...entry.recent_tasks],
      layout_preferences: { ...DEFAULT_WORKSPACE_LAYOUT, ...entry.layout_preferences },
      created_at: entry.created_at,
      updated_at: entry.updated_at,
    };
  }

  const VALID_FOCUS_TABS = new Set(['all', 'overdue', 'today', 'upcoming', 'high_priority']);

  function sanitizeLayoutPatch(raw = {}) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new ApiError(400, 'layout_preferences must be an object.');
    }
    const patch = {};
    const boolKeys = [
      'show_pinned_projects',
      'show_focus',
      'show_schedule',
      'show_recent_updates',
      'show_recent_items',
      'compact_cards',
    ];
    for (const key of boolKeys) {
      if (raw[key] !== undefined) {
        if (typeof raw[key] !== 'boolean') {
          throw new ApiError(400, `${key} must be a boolean.`);
        }
        patch[key] = raw[key];
      }
    }
    if (raw.focus_default_tab !== undefined) {
      const tab = String(raw.focus_default_tab).trim().toLowerCase();
      if (!VALID_FOCUS_TABS.has(tab)) {
        throw new ApiError(400, 'Invalid focus_default_tab value.');
      }
      patch.focus_default_tab = tab;
    }
    return patch;
  }

  function removeFileSafely(baseDir, filename) {
    if (!filename) return;
    const target = resolveConfinedPath(baseDir, filename);
    if (target && fs.existsSync(target)) {
      try {
        fs.unlinkSync(target);
      } catch {
        // Ignore cleanup failure
      }
    }
  }

  function saveImageFile(baseDir, buffer, ext) {
    fs.mkdirSync(baseDir, { recursive: true });
    const filename = `${crypto.randomUUID()}${ext}`;
    const target = resolveConfinedPath(baseDir, filename);
    if (!target) {
      throw new ApiError(400, 'Invalid file storage path.');
    }
    fs.writeFileSync(target, buffer);
    return filename;
  }

  function resolveActor(actorId = null, requestedOrgId = null) {
    const numericId = Number(actorId);
    if (Number.isInteger(numericId) && numericId > 0) {
      const found = organizationsStore.getRawMembershipById(numericId);
      if (!found) {
        throw new ApiError(404, 'Active employee identity not found.');
      }
      if (requestedOrgId != null && Number(requestedOrgId) !== found.organization) {
        throw new ApiError(403, 'You do not have permission to access another organization.');
      }
      return found;
    }

    if (requestedOrgId != null) {
      const orgMembers = organizationsStore.getRawMembersByOrganization(Number(requestedOrgId));
      const admin = orgMembers.find((m) => m.role === 'organization_admin') || orgMembers[0];
      if (admin) return admin;
    }

    const defaultMember = organizationsStore.getRawMembershipById(1);
    if (defaultMember) return defaultMember;

    const orgs = organizationsStore.listOrganizations().results;
    for (const org of orgs) {
      const members = organizationsStore.getRawMembersByOrganization(org.id);
      if (members.length > 0) return members[0];
    }
    throw new ApiError(404, 'No active employee found.');
  }

  function assertCanViewOrgSettings(actor, orgId) {
    if (actor.organization !== Number(orgId)) {
      throw new ApiError(403, 'You do not have permission to view settings for another organization.');
    }
  }

  function assertCanEditOrgSettings(actor, orgId) {
    if (actor.organization !== Number(orgId)) {
      throw new ApiError(403, 'You do not have permission to modify another organization.');
    }
    if (actor.role !== 'organization_admin') {
      throw new ApiError(403, 'Only organization administrators can modify workspace settings or branding.');
    }
  }

  function serializeProfile(actor) {
    const ext = ensureProfileExt(actor.id);
    const prefs = ensureUserPrefs(actor.id);
    const org = organizationsStore.getOrganization(actor.organization);

    let teams = [];
    if (teamsStore && typeof teamsStore.listAllOrganizationMemberships === 'function') {
      try {
        const teamResult = teamsStore.listAllOrganizationMemberships(org.id);
        const memberRows = Array.isArray(teamResult?.results) ? teamResult.results : [];
        teams = memberRows
          .filter((row) => row.employee_id === actor.id || row.membership_id === actor.id || row.member_id === actor.id)
          .map((row) => ({
            id: row.team || row.team_id,
            name: row.team_name || `Team #${row.team || row.team_id}`,
            role: row.team_role || row.role || 'member',
          }))
          .filter((item) => item.id);
      } catch {
        teams = [];
      }
    }

    if (teams.length === 0 && teamsStore && typeof teamsStore.getRawTeamsByOrganization === 'function') {
      try {
        const rawTeams = teamsStore.getRawTeamsByOrganization(org.id) || [];
        teams = rawTeams
          .filter((team) => {
            if (team.leader === actor.id || team.leader_id === actor.id) return true;
            if (typeof teamsStore.listMembers === 'function') {
              try {
                const members = teamsStore.listMembers(team.id)?.results || [];
                return members.some((m) => m.employee === actor.id || m.membership_id === actor.id || m.id === actor.id);
              } catch {
                return false;
              }
            }
            return false;
          })
          .map((team) => ({
            id: team.id,
            name: team.name,
            role: team.leader === actor.id || team.leader_id === actor.id ? 'leader' : 'member',
          }));
      } catch {
        teams = [];
      }
    }

    let projects = [];
    if (projectsStore && typeof projectsStore.getRawProjectsByOrganization === 'function') {
      try {
        const rawProjects = projectsStore.getRawProjectsByOrganization(org.id) || [];
        projects = rawProjects
          .filter((p) => {
            if (p.project_manager === actor.id || p.manager === actor.id) return true;
            if (typeof projectsStore.listMembers === 'function') {
              try {
                const members = projectsStore.listMembers(p.id)?.results || [];
                return members.some((m) => m.employee === actor.id || m.membership === actor.id || m.membership_id === actor.id);
              } catch {
                return false;
              }
            }
            return false;
          })
          .slice(0, 8)
          .map((p) => ({
            id: p.id,
            name: p.name,
            key: p.project_key || p.key || '',
            status: p.status,
            priority: p.priority,
            progress: p.progress_percentage ?? 0,
          }));
      } catch {
        projects = [];
      }
    }

    let tasksSummary = { total: 0, completed: 0, in_progress: 0, overdue: 0, items: [] };
    if (tasksStore && typeof tasksStore.getMyTasks === 'function') {
      try {
        const my = tasksStore.getMyTasks({ organization: org.id, assignee: actor.id, tab: 'all' });
        const rows = Array.isArray(my?.results) ? my.results : [];
        const today = new Date().toISOString().slice(0, 10);
        tasksSummary = {
          total: rows.length,
          completed: rows.filter((t) => t.status === 'done').length,
          in_progress: rows.filter((t) => t.status === 'in_progress' || t.status === 'in_review').length,
          overdue: rows.filter((t) => t.status !== 'done' && t.status !== 'cancelled' && t.due_date && t.due_date < today).length,
          items: rows.slice(0, 6).map((t) => ({
            id: t.id,
            task_key: t.task_key,
            title: t.title,
            status: t.status,
            priority: t.priority,
            due_date: t.due_date,
          })),
        };
      } catch {
        // Leave default summary
      }
    }

    let recentActivity = [];
    if (notificationsStore && typeof notificationsStore.buildActivityFeed === 'function') {
      try {
        const feed = notificationsStore.buildActivityFeed(org.id, { limit: 6 });
        const rows = Array.isArray(feed?.results) ? feed.results : Array.isArray(feed) ? feed : [];
        recentActivity = rows.slice(0, 6).map((item) => ({
          id: item.id,
          action: item.action || item.event_type || 'activity',
          description: item.description || item.title || item.message || '',
          created_at: item.created_at || item.timestamp,
          actor_name: item.actor_name || actor.full_name,
        }));
      } catch {
        recentActivity = [];
      }
    }

    return {
      id: actor.id,
      user_id: actor.id,
      organization_id: org.id,
      organization_name: org.name,
      full_name: actor.full_name,
      email: actor.email,
      phone: ext.phone || actor.phone || '',
      job_title: actor.job_title || '',
      department: actor.department || '',
      employee_id: actor.employee_id || '',
      role: actor.role,
      role_label: actor.role_label || actor.role,
      bio: ext.bio || '',
      location: ext.location || '',
      timezone: prefs.timezone,
      language: prefs.language,
      joined_at: actor.joined_at || null,
      status: actor.status,
      avatar_url: ext.avatar_file ? `/api/profile/me/avatar/?v=${encodeURIComponent(ext.updated_at || '')}` : null,
      completion_percentage: computeProfileCompletion(actor, ext),
      teams,
      projects,
      tasks_summary: tasksSummary,
      recent_activity: recentActivity,
      identity_mode: 'development_only',
    };
  }

  function serializeOrgSettings(org, ws, actor) {
    return {
      organization_id: org.id,
      name: org.name,
      description: org.description || '',
      industry: org.industry || '',
      website: org.website || '',
      email: org.email || '',
      phone: org.phone || '',
      address: org.address || '',
      location: org.location || '',
      timezone: org.timezone || 'UTC',
      date_format: org.date_format || 'YYYY-MM-DD',
      default_language: org.default_language || 'en',
      logo_url: ws.logo_file
        ? `/api/organizations/${org.id}/logo/?v=${encodeURIComponent(ws.updated_at || '')}`
        : org.logo || null,
      working_days: Array.isArray(ws.working_days) ? ws.working_days : ['mon', 'tue', 'wed', 'thu', 'fri'],
      work_start_time: ws.work_start_time || '09:00',
      work_end_time: ws.work_end_time || '18:00',
      week_starts_on: ws.week_starts_on || 'monday',
      default_date_format: ws.default_date_format || org.date_format || 'YYYY-MM-DD',
      default_theme: ws.default_theme || 'light',
      can_edit: actor.role === 'organization_admin',
    };
  }

  function validatePreferencePatch(payload = {}, allowedKeys = null) {
    const errors = {};
    const patch = {};
    const keys = allowedKeys
      ? new Set(allowedKeys)
      : new Set([
          'theme',
          'layout_density',
          'sidebar_collapsed',
          'reduced_motion',
          'timezone',
          'language',
          'date_format',
          'time_format',
        ]);

    if (keys.has('theme') && payload.theme !== undefined) {
      const value = String(payload.theme).trim();
      if (!ALLOWED_THEMES.includes(value)) {
        errors.theme = 'Theme must be light, dark, or system.';
      } else {
        patch.theme = value;
      }
    }

    if (keys.has('layout_density') && payload.layout_density !== undefined) {
      const value = String(payload.layout_density).trim();
      if (!ALLOWED_DENSITIES.includes(value)) {
        errors.layout_density = 'Density must be comfortable or compact.';
      } else {
        patch.layout_density = value;
      }
    }

    if (keys.has('sidebar_collapsed') && payload.sidebar_collapsed !== undefined) {
      if (typeof payload.sidebar_collapsed !== 'boolean') {
        errors.sidebar_collapsed = 'sidebar_collapsed must be a boolean.';
      } else {
        patch.sidebar_collapsed = payload.sidebar_collapsed;
      }
    }

    if (keys.has('reduced_motion') && payload.reduced_motion !== undefined) {
      if (typeof payload.reduced_motion !== 'boolean') {
        errors.reduced_motion = 'reduced_motion must be a boolean.';
      } else {
        patch.reduced_motion = payload.reduced_motion;
      }
    }

    if (keys.has('timezone') && payload.timezone !== undefined) {
      const value = String(payload.timezone).trim();
      if (!isValidTimezone(value)) {
        errors.timezone = 'Select a valid IANA timezone.';
      } else {
        patch.timezone = value;
      }
    }

    if (keys.has('language') && payload.language !== undefined) {
      const value = String(payload.language).trim().toLowerCase();
      if (!ALLOWED_LANGUAGES.includes(value)) {
        errors.language = 'Selected language is not currently supported. Only English (en) is implemented.';
      } else {
        patch.language = value;
      }
    }

    if (keys.has('date_format') && payload.date_format !== undefined) {
      const value = String(payload.date_format).trim();
      if (!ALLOWED_DATE_FORMATS.includes(value)) {
        errors.date_format = 'Unsupported date format.';
      } else {
        patch.date_format = value;
      }
    }

    if (keys.has('time_format') && payload.time_format !== undefined) {
      const value = String(payload.time_format).trim();
      if (!ALLOWED_TIME_FORMATS.includes(value)) {
        errors.time_format = 'Time format must be 12h or 24h.';
      } else {
        patch.time_format = value;
      }
    }

    if (Object.keys(errors).length > 0) {
      throw new ApiError(400, 'Please fix the highlighted preference fields.', errors);
    }
    return patch;
  }

  return {
    getMyProfile(actorId = null) {
      const actor = resolveActor(actorId);
      return serializeProfile(actor);
    },

    updateMyProfile(payload = {}, actorId = null) {
      const actor = resolveActor(actorId);
      const ext = ensureProfileExt(actor.id);
      const prefs = ensureUserPrefs(actor.id);
      const errors = {};
      const memberPatch = {};

      if (payload.full_name !== undefined) {
        const name = String(payload.full_name || '').trim();
        if (name.length < 2) errors.full_name = 'Full name must be at least 2 characters.';
        else if (name.length > 150) errors.full_name = 'Full name must be 150 characters or fewer.';
        else memberPatch.full_name = name;
      }

      if (payload.job_title !== undefined) {
        const title = String(payload.job_title || '').trim();
        if (!title) errors.job_title = 'Job title is required.';
        else if (title.length > 120) errors.job_title = 'Job title must be 120 characters or fewer.';
        else memberPatch.job_title = title;
      }

      if (payload.phone !== undefined) {
        const phone = String(payload.phone || '').trim();
        if (phone.length > 40) errors.phone = 'Phone number must be 40 characters or fewer.';
        else {
          memberPatch.phone = phone;
          ext.phone = phone;
        }
      }

      if (payload.bio !== undefined) {
        const bio = String(payload.bio || '').trim();
        if (bio.length > 600) errors.bio = 'Bio must be 600 characters or fewer.';
        else ext.bio = bio;
      }

      if (payload.location !== undefined) {
        const loc = String(payload.location || '').trim();
        if (loc.length > 160) errors.location = 'Location must be 160 characters or fewer.';
        else ext.location = loc;
      }

      if (payload.timezone !== undefined) {
        const tz = String(payload.timezone || '').trim();
        if (tz && !isValidTimezone(tz)) errors.timezone = 'Select a valid IANA timezone.';
        else if (tz) prefs.timezone = tz;
      }

      if (payload.language !== undefined) {
        const lang = String(payload.language || '').trim().toLowerCase();
        if (lang && !ALLOWED_LANGUAGES.includes(lang)) {
          errors.language = 'Selected language is not currently supported. Only English (en) is implemented.';
        } else if (lang) {
          prefs.language = lang;
        }
      }

      if (Object.keys(errors).length > 0) {
        throw new ApiError(400, 'Please fix the highlighted profile fields.', errors);
      }

      if (Object.keys(memberPatch).length > 0) {
        organizationsStore.updateEmployee(actor.organization, actor.id, memberPatch);
      }

      const now = new Date().toISOString();
      ext.updated_at = now;
      prefs.updated_at = now;
      save();

      const updatedActor = resolveActor(actor.id);
      return serializeProfile(updatedActor);
    },

    getMyAvatar(actorId = null) {
      const actor = resolveActor(actorId);
      const ext = ensureProfileExt(actor.id);
      if (!ext.avatar_file) {
        throw new ApiError(404, 'No profile picture uploaded.');
      }
      const target = resolveConfinedPath(avatarsDir, ext.avatar_file);
      if (!target || !fs.existsSync(target)) {
        throw new ApiError(404, 'Profile picture file not found.');
      }
      return {
        filePath: target,
        mime: ext.avatar_mime || 'application/octet-stream',
      };
    },

    uploadMyAvatar(fileInfo, actorId = null) {
      const actor = resolveActor(actorId);
      const { mime, ext: fileExt } = validateImageBuffer(fileInfo);
      const ext = ensureProfileExt(actor.id);
      if (ext.avatar_file) {
        removeFileSafely(avatarsDir, ext.avatar_file);
      }
      ext.avatar_file = saveImageFile(avatarsDir, fileInfo.buffer, fileExt);
      ext.avatar_mime = mime;
      ext.updated_at = new Date().toISOString();
      save();
      return serializeProfile(actor);
    },

    deleteMyAvatar(actorId = null) {
      const actor = resolveActor(actorId);
      const ext = ensureProfileExt(actor.id);
      if (ext.avatar_file) {
        removeFileSafely(avatarsDir, ext.avatar_file);
        ext.avatar_file = null;
        ext.avatar_mime = null;
        ext.updated_at = new Date().toISOString();
        save();
      }
      return serializeProfile(actor);
    },

    getPreferences(actorId = null) {
      const actor = resolveActor(actorId);
      return { ...ensureUserPrefs(actor.id) };
    },

    updatePreferences(payload = {}, actorId = null, allowedKeys = null) {
      const actor = resolveActor(actorId);
      const prefs = ensureUserPrefs(actor.id);
      const patch = validatePreferencePatch(payload, allowedKeys);
      Object.assign(prefs, patch, { updated_at: new Date().toISOString() });
      save();
      return { ...prefs };
    },

    getOrganizationSettings(orgId, actorId = null) {
      const org = organizationsStore.getOrganization(orgId);
      const actor = resolveActor(actorId, org.id);
      assertCanViewOrgSettings(actor, org.id);
      const ws = ensureWorkspacePrefs(org);
      return serializeOrgSettings(org, ws, actor);
    },

    updateOrganizationSettings(orgId, payload = {}, actorId = null) {
      const org = organizationsStore.getOrganization(orgId);
      const actor = resolveActor(actorId, org.id);
      assertCanEditOrgSettings(actor, org.id);
      const ws = ensureWorkspacePrefs(org);

      const errors = {};
      const orgPatch = {};
      const orgFields = [
        'name',
        'description',
        'industry',
        'website',
        'email',
        'phone',
        'address',
        'location',
        'timezone',
        'date_format',
        'default_language',
      ];
      for (const field of orgFields) {
        if (payload[field] !== undefined) {
          orgPatch[field] = payload[field];
        }
      }

      if (orgPatch.timezone !== undefined && !isValidTimezone(orgPatch.timezone)) {
        errors.timezone = 'Select a valid IANA timezone.';
      }
      if (orgPatch.default_language !== undefined) {
        const lang = String(orgPatch.default_language || '').trim().toLowerCase();
        if (!ALLOWED_LANGUAGES.includes(lang)) {
          errors.default_language = 'Only English (en) is currently implemented.';
        } else {
          orgPatch.default_language = lang;
        }
      }
      if (orgPatch.date_format !== undefined && !ALLOWED_DATE_FORMATS.includes(String(orgPatch.date_format))) {
        errors.date_format = 'Unsupported date format.';
      }

      const wsPatch = {};
      if (payload.working_days !== undefined) {
        if (!Array.isArray(payload.working_days)) {
          errors.working_days = 'Working days must be a list of weekday codes.';
        } else {
          const cleaned = Array.from(
            new Set(payload.working_days.map((d) => String(d).toLowerCase().slice(0, 3)))
          );
          if (cleaned.length === 0 || cleaned.some((d) => !ALLOWED_DAYS.includes(d))) {
            errors.working_days = 'Working days must be valid weekday codes (mon..sun).';
          } else {
            wsPatch.working_days = cleaned;
          }
        }
      }

      if (payload.work_start_time !== undefined) {
        if (!isValidTimeString(payload.work_start_time)) {
          errors.work_start_time = 'Enter a valid start time (HH:MM).';
        } else {
          wsPatch.work_start_time = String(payload.work_start_time).trim();
        }
      }

      if (payload.work_end_time !== undefined) {
        if (!isValidTimeString(payload.work_end_time)) {
          errors.work_end_time = 'Enter a valid end time (HH:MM).';
        } else {
          wsPatch.work_end_time = String(payload.work_end_time).trim();
        }
      }

      if (payload.week_starts_on !== undefined) {
        const low = String(payload.week_starts_on).trim().toLowerCase();
        if (!ALLOWED_WEEK_STARTS.includes(low)) {
          errors.week_starts_on = 'Week start must be sunday, monday, or saturday.';
        } else {
          wsPatch.week_starts_on = low;
        }
      }

      if (payload.default_date_format !== undefined) {
        const fmt = String(payload.default_date_format).trim();
        if (!ALLOWED_DATE_FORMATS.includes(fmt)) {
          errors.default_date_format = 'Unsupported default date format.';
        } else {
          wsPatch.default_date_format = fmt;
        }
      }

      if (payload.default_theme !== undefined) {
        const theme = String(payload.default_theme).trim();
        if (!ALLOWED_THEMES.includes(theme)) {
          errors.default_theme = 'Default theme must be light, dark, or system.';
        } else {
          wsPatch.default_theme = theme;
        }
      }

      if (Object.keys(errors).length > 0) {
        throw new ApiError(400, 'Please fix the highlighted workspace settings.', errors);
      }

      let updatedOrg = org;
      if (Object.keys(orgPatch).length > 0) {
        updatedOrg = organizationsStore.updateOrganization(org.id, orgPatch, { partial: true });
      }

      if (Object.keys(wsPatch).length > 0) {
        Object.assign(ws, wsPatch, { updated_at: new Date().toISOString() });
        save();
      }

      return serializeOrgSettings(updatedOrg, ws, actor);
    },

    getOrganizationLogo(orgId) {
      const org = organizationsStore.getOrganization(orgId);
      const ws = ensureWorkspacePrefs(org);
      if (!ws.logo_file) {
        throw new ApiError(404, 'No organization logo uploaded.');
      }
      const target = resolveConfinedPath(logosDir, ws.logo_file);
      if (!target || !fs.existsSync(target)) {
        throw new ApiError(404, 'Organization logo file not found.');
      }
      return {
        filePath: target,
        mime: ws.logo_mime || 'application/octet-stream',
      };
    },

    uploadOrganizationLogo(orgId, fileInfo, actorId = null) {
      const org = organizationsStore.getOrganization(orgId);
      const actor = resolveActor(actorId, org.id);
      assertCanEditOrgSettings(actor, org.id);
      const { mime, ext: fileExt } = validateImageBuffer(fileInfo);
      const ws = ensureWorkspacePrefs(org);
      if (ws.logo_file) {
        removeFileSafely(logosDir, ws.logo_file);
      }
      ws.logo_file = saveImageFile(logosDir, fileInfo.buffer, fileExt);
      ws.logo_mime = mime;
      ws.updated_at = new Date().toISOString();
      save();
      return serializeOrgSettings(org, ws, actor);
    },

    deleteOrganizationLogo(orgId, actorId = null) {
      const org = organizationsStore.getOrganization(orgId);
      const actor = resolveActor(actorId, org.id);
      assertCanEditOrgSettings(actor, org.id);
      const ws = ensureWorkspacePrefs(org);
      if (ws.logo_file) {
        removeFileSafely(logosDir, ws.logo_file);
        ws.logo_file = null;
        ws.logo_mime = null;
        ws.updated_at = new Date().toISOString();
        save();
      }
      return serializeOrgSettings(org, ws, actor);
    },

    getUserWorkspace(actorId = null) {
      const actor = resolveActor(actorId);
      return serializeUserWorkspace(actor);
    },

    updateUserWorkspace(payload = {}, actorId = null) {
      const actor = resolveActor(actorId);
      const entry = ensureUserWorkspacePrefs(actor.id);

      if (payload.pinned_project_ids !== undefined) {
        if (!Array.isArray(payload.pinned_project_ids)) {
          throw new ApiError(400, 'pinned_project_ids must be an array of project IDs.');
        }
        const uniqueValid = [];
        const seen = new Set();
        for (const rawId of payload.pinned_project_ids) {
          const validId = assertProjectInActorOrg(actor, rawId);
          if (!seen.has(validId)) {
            seen.add(validId);
            uniqueValid.push(validId);
          }
          if (uniqueValid.length >= MAX_PINNED_PROJECTS) break;
        }
        entry.pinned_project_ids = uniqueValid;
      }

      if (payload.layout_preferences !== undefined) {
        const layoutPatch = sanitizeLayoutPatch(payload.layout_preferences);
        entry.layout_preferences = {
          ...entry.layout_preferences,
          ...layoutPatch,
        };
      }

      entry.updated_at = new Date().toISOString();
      save();
      return serializeUserWorkspace(actor);
    },

    pinProject(projectId, actorId = null) {
      const actor = resolveActor(actorId);
      const validId = assertProjectInActorOrg(actor, projectId);
      const entry = ensureUserWorkspacePrefs(actor.id);
      if (!entry.pinned_project_ids.includes(validId)) {
        if (entry.pinned_project_ids.length >= MAX_PINNED_PROJECTS) {
          throw new ApiError(400, `You can pin up to ${MAX_PINNED_PROJECTS} projects.`);
        }
        entry.pinned_project_ids = [...entry.pinned_project_ids, validId];
        entry.updated_at = new Date().toISOString();
        save();
      }
      return serializeUserWorkspace(actor);
    },

    unpinProject(projectId, actorId = null) {
      const actor = resolveActor(actorId);
      const numericId = Number(projectId);
      if (!Number.isInteger(numericId) || numericId <= 0) {
        throw new ApiError(400, 'A valid project ID is required.');
      }
      const entry = ensureUserWorkspacePrefs(actor.id);
      const next = entry.pinned_project_ids.filter((id) => Number(id) !== numericId);
      if (next.length !== entry.pinned_project_ids.length) {
        entry.pinned_project_ids = next;
        entry.updated_at = new Date().toISOString();
        save();
      }
      return serializeUserWorkspace(actor);
    },

    recordRecentWorkspaceItem(payload = {}, actorId = null) {
      const actor = resolveActor(actorId);
      const entry = ensureUserWorkspacePrefs(actor.id);
      const itemType = String(payload.item_type || '').trim().toLowerCase();
      const now = new Date().toISOString();

      if (itemType === 'project') {
        const validId = assertProjectInActorOrg(actor, payload.item_id);
        entry.recent_projects = [
          { id: validId, viewed_at: now },
          ...entry.recent_projects.filter((item) => Number(item.id) !== validId),
        ].slice(0, MAX_RECENT_ITEMS);
      } else if (itemType === 'task') {
        const validId = assertTaskInActorOrg(actor, payload.item_id);
        entry.recent_tasks = [
          { id: validId, viewed_at: now },
          ...entry.recent_tasks.filter((item) => Number(item.id) !== validId),
        ].slice(0, MAX_RECENT_ITEMS);
      } else {
        throw new ApiError(400, 'item_type must be "project" or "task".');
      }

      entry.updated_at = now;
      save();
      return serializeUserWorkspace(actor);
    },
  };
}
