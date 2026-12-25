import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ApiError } from './organizationsStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_SEARCH_FILE = path.resolve(__dirname, '..', 'data', 'search.store.json');

const PRIVILEGED_ROLES = new Set(['organization_admin', 'project_manager', 'team_lead']);
const PRIORITY_WEIGHT = { critical: 4, high: 3, medium: 2, low: 1 };
const VALID_SEARCH_TYPES = new Set([
  'all',
  'projects',
  'tasks',
  'teams',
  'employees',
  'organizations',
  'conversations',
  'messages',
  'meetings',
  'files',
  'notifications',
  'activity',
]);

export const ALLOWED_FILTER_FIELDS = {
  all: new Set(['category', 'start_date', 'end_date', 'project', 'team', 'status', 'priority']),
  projects: new Set([
    'status',
    'priority',
    'manager',
    'team',
    'start_date',
    'end_date',
    'deadline_from',
    'deadline_to',
    'min_progress',
    'max_progress',
    'active_only',
    'completed_only',
    'delayed_only',
  ]),
  tasks: new Set([
    'project',
    'team',
    'assignee',
    'creator',
    'status',
    'priority',
    'due_from',
    'due_to',
    'created_from',
    'created_to',
    'overdue',
    'completed',
    'unassigned',
    'tags',
  ]),
  teams: new Set(['department', 'leader', 'min_size', 'max_size', 'status']),
  employees: new Set(['department', 'job_title', 'team', 'status', 'joined_from', 'joined_to', 'role']),
  messages: new Set(['conversation', 'sender', 'date_from', 'date_to', 'message_type', 'has_attachments']),
  meetings: new Set(['event_type', 'status', 'date_from', 'date_to', 'project', 'team']),
  files: new Set(['file_type', 'uploader', 'date_from', 'date_to', 'project', 'task', 'conversation']),
};

export const ALLOWED_SORT_FIELDS = {
  all: new Set(['relevance', 'created_at', 'updated_at', 'title']),
  projects: new Set(['name', 'created_at', 'deadline', 'priority', 'progress', 'relevance']),
  tasks: new Set(['title', 'created_at', 'updated_at', 'due_date', 'priority', 'status', 'relevance']),
  teams: new Set(['name', 'created_at', 'member_count', 'relevance']),
  employees: new Set(['full_name', 'joined_at', 'department', 'role', 'relevance']),
  messages: new Set(['created_at', 'relevance']),
  meetings: new Set(['start_datetime', 'title', 'relevance']),
  files: new Set(['uploaded_at', 'original_filename', 'file_size', 'relevance']),
};

const ALLOWED_OPERATORS = new Set(['eq', 'in', 'gte', 'lte', 'icontains']);

function toInt(value) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function toBool(value) {
  if (value === true || value === false) return value;
  const s = String(value ?? '').trim().toLowerCase();
  if (s === '1' || s === 'true' || s === 'yes') return true;
  if (s === '0' || s === 'false' || s === 'no') return false;
  return null;
}

function toDateStr(value) {
  if (!value) return null;
  const s = String(value).trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

function toList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
  return String(value).split(',').map((v) => v.trim()).filter(Boolean);
}

function sanitizeQuery(raw) {
  const q = String(raw ?? '').trim();
  if (q.length > 200) {
    throw new ApiError(400, 'Search query cannot exceed 200 characters.');
  }
  return q;
}

function parsePagination(params = {}, defaultSize = 20) {
  const page = toInt(params.page) || 1;
  const rawSize = toInt(params.page_size || params.limit) || defaultSize;
  const pageSize = Math.min(rawSize, 100);
  return { page, pageSize, offset: (page - 1) * pageSize };
}

function makeSnippet(text, query, radius = 70) {
  const raw = String(text || '');
  if (!query || raw.length <= radius * 2) return raw.slice(0, 180);
  const idx = raw.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return raw.slice(0, 180);
  const start = Math.max(0, idx - radius);
  const end = Math.min(raw.length, idx + query.length + radius);
  return `${start > 0 ? '...' : ''}${raw.slice(start, end)}${end < raw.length ? '...' : ''}`;
}

export function validateSavedFilters(searchType, filters) {
  if (filters === null || filters === undefined) return {};
  if (typeof filters !== 'object' || Array.isArray(filters)) {
    throw new ApiError(400, 'Filters must be a JSON object.');
  }
  const allowed = ALLOWED_FILTER_FIELDS[searchType];
  if (!allowed) return {};
  const cleaned = {};
  for (const [key, val] of Object.entries(filters)) {
    if (!allowed.has(key)) {
      throw new ApiError(400, `Filter field '${key}' is not allowed for search type '${searchType}'.`);
    }
    if (val && typeof val === 'object' && !Array.isArray(val) && val.op && !ALLOWED_OPERATORS.has(val.op)) {
      throw new ApiError(400, `Operator '${val.op}' is not allowed.`);
    }
    cleaned[key] = val;
  }
  return cleaned;
}

function validateSortBy(searchType, sortBy) {
  if (!sortBy) return 'relevance';
  const allowed = ALLOWED_SORT_FIELDS[searchType] || ALLOWED_SORT_FIELDS.all;
  if (!allowed.has(sortBy)) {
    throw new ApiError(400, `Sort field '${sortBy}' is not allowed for search type '${searchType}'.`);
  }
  return sortBy;
}

export function createSearchStore(
  organizationsStore,
  teamsStore,
  projectsStore,
  tasksStore,
  chatStore,
  calendarStore,
  notificationsStore,
  { filePath = DEFAULT_SEARCH_FILE, persist = true } = {}
) {
  let state = { nextSavedId: 1, nextHistoryId: 1, savedSearches: [], history: [] };

  if (persist && fs.existsSync(filePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (parsed && Array.isArray(parsed.savedSearches) && Array.isArray(parsed.history)) {
        state = {
          nextSavedId: Number(parsed.nextSavedId) || parsed.savedSearches.length + 1,
          nextHistoryId: Number(parsed.nextHistoryId) || parsed.history.length + 1,
          savedSearches: parsed.savedSearches,
          history: parsed.history,
        };
      }
    } catch {
      // Keep empty default state
    }
  }

  function save() {
    if (!persist) return;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf8');
  }

  function resolveActor(actorId, requestedOrgId = null) {
    const orgs = organizationsStore.listOrganizations().results || [];
    const numActor = toInt(actorId);
    if (numActor) {
      const member = organizationsStore.getRawMembershipById(numActor);
      if (!member) throw new ApiError(403, 'Actor membership not found.');
      if (requestedOrgId && Number(member.organization) !== Number(requestedOrgId)) {
        throw new ApiError(403, 'Cross-organization search access is forbidden.');
      }
      return member;
    }
    const targetOrg = toInt(requestedOrgId) || orgs[0]?.id || null;
    const members = targetOrg ? organizationsStore.getRawMembersByOrganization(targetOrg) : [];
    const fallback = members[0];
    if (!fallback) throw new ApiError(404, 'No organization members found.');
    return fallback;
  }

  function recordHistory(actor, query, searchType = 'all') {
    const clean = String(query || '').trim();
    if (clean.length < 2) return;
    const latest = state.history.find(
      (h) => h.organization_membership === actor.id && h.organization === actor.organization
    );
    if (latest && latest.query.toLowerCase() === clean.toLowerCase() && latest.search_type === searchType) {
      return;
    }
    state.history.unshift({
      id: state.nextHistoryId++,
      organization: actor.organization,
      organization_membership: actor.id,
      query: clean.slice(0, 200),
      search_type: searchType,
      searched_at: new Date().toISOString(),
    });
    if (state.history.length > 500) {
      state.history = state.history.slice(0, 500);
    }
    save();
  }

  function canViewEmployeeId(actor, emp) {
    return PRIVILEGED_ROLES.has(actor.role) || Number(actor.id) === Number(emp.id);
  }

  function searchOrganizations(actor, query, limit = 5) {
    const needle = query.toLowerCase();
    const orgs = (organizationsStore.listOrganizations().results || []).filter(
      (o) => Number(o.id) === Number(actor.organization)
    );
    const matched = needle
      ? orgs.filter(
          (o) =>
            String(o.name || '').toLowerCase().includes(needle) ||
            String(o.description || '').toLowerCase().includes(needle) ||
            String(o.industry || '').toLowerCase().includes(needle)
        )
      : orgs;
    return {
      count: matched.length,
      results: matched.slice(0, limit).map((o) => ({
        id: o.id,
        type: 'organizations',
        title: o.name,
        subtitle: o.industry || 'Organization',
        description: makeSnippet(o.description, query),
        status: o.status,
        url: '/organization',
      })),
    };
  }

  function searchProjects(actor, query = '', params = {}, { paginate = true } = {}) {
    const needle = query.toLowerCase();
    const today = new Date().toISOString().slice(0, 10);
    const tasks = tasksStore.listTasks({ organization: actor.organization, pageSize: 2000 }).results || [];
    const statuses = toList(params.status);
    const priorities = toList(params.priority);
    const managerId = toInt(params.manager || params.project_manager);
    const teamId = toInt(params.team);
    const startDate = toDateStr(params.start_date);
    const endDate = toDateStr(params.end_date);
    const deadlineFrom = toDateStr(params.deadline_from);
    const deadlineTo = toDateStr(params.deadline_to);
    const activeOnly = toBool(params.active_only);
    const completedOnly = toBool(params.completed_only);
    const delayedOnly = toBool(params.delayed_only);
    const minProgress = params.min_progress !== undefined && params.min_progress !== '' ? Number(params.min_progress) : null;
    const maxProgress = params.max_progress !== undefined && params.max_progress !== '' ? Number(params.max_progress) : null;

    let rows = (projectsStore.getRawProjectsByOrganization(actor.organization) || []).filter((p) => !p.archived);
    if (needle) {
      rows = rows.filter(
        (p) =>
          String(p.name || '').toLowerCase().includes(needle) ||
          String(p.project_key || '').toLowerCase().includes(needle) ||
          String(p.description || '').toLowerCase().includes(needle)
      );
    }
    if (statuses.length) rows = rows.filter((p) => statuses.includes(p.status));
    if (priorities.length) rows = rows.filter((p) => priorities.includes(p.priority));
    if (managerId) rows = rows.filter((p) => Number(p.manager) === managerId);
    if (teamId) rows = rows.filter((p) => Number(p.team) === teamId);
    if (startDate) rows = rows.filter((p) => p.start_date && p.start_date >= startDate);
    if (endDate) rows = rows.filter((p) => p.end_date && p.end_date <= endDate);
    if (deadlineFrom) rows = rows.filter((p) => p.end_date && p.end_date >= deadlineFrom);
    if (deadlineTo) rows = rows.filter((p) => p.end_date && p.end_date <= deadlineTo);
    if (activeOnly) rows = rows.filter((p) => p.status === 'active');
    if (completedOnly) rows = rows.filter((p) => p.status === 'completed');
    if (delayedOnly) {
      rows = rows.filter(
        (p) => p.end_date && p.end_date < today && p.status !== 'completed' && p.status !== 'cancelled'
      );
    }

    let mapped = rows.map((p) => {
      const pTasks = tasks.filter((t) => Number(t.project) === Number(p.id) && t.status !== 'cancelled');
      const doneCount = pTasks.filter((t) => t.status === 'done').length;
      const progress = pTasks.length ? Math.round((doneCount / pTasks.length) * 1000) / 10 : null;
      const manager = p.manager ? organizationsStore.getRawMembershipById(p.manager) : null;
      const team = p.team ? teamsStore.getRawTeamById(p.team) : null;
      return {
        id: p.id,
        type: 'projects',
        title: p.name,
        project_key: p.project_key,
        description: makeSnippet(p.description, query),
        status: p.status,
        priority: p.priority,
        manager_name: manager?.full_name || 'Unassigned',
        team_name: team?.name || null,
        start_date: p.start_date || null,
        end_date: p.end_date || null,
        created_at: p.created_at,
        progress,
        url: `/projects/${p.id}`,
      };
    });

    if (Number.isFinite(minProgress)) {
      mapped = mapped.filter((p) => p.progress !== null && p.progress >= minProgress);
    }
    if (Number.isFinite(maxProgress)) {
      mapped = mapped.filter((p) => p.progress !== null && p.progress <= maxProgress);
    }

    const sortBy = params.sort_by || 'relevance';
    const dir = params.sort_order === 'asc' ? 1 : -1;
    mapped.sort((a, b) => {
      if (sortBy === 'name') return a.title.localeCompare(b.title) * dir;
      if (sortBy === 'deadline') return String(a.end_date || '9999').localeCompare(String(b.end_date || '9999')) * dir;
      if (sortBy === 'priority') return ((PRIORITY_WEIGHT[a.priority] || 0) - (PRIORITY_WEIGHT[b.priority] || 0)) * dir;
      if (sortBy === 'progress') return ((a.progress ?? -1) - (b.progress ?? -1)) * dir;
      if (sortBy === 'created_at') return String(a.created_at || '').localeCompare(String(b.created_at || '')) * dir;
      return String(b.created_at || '').localeCompare(String(a.created_at || ''));
    });

    const { page, pageSize, offset } = parsePagination(params);
    return {
      count: mapped.length,
      page,
      page_size: pageSize,
      results: paginate ? mapped.slice(offset, offset + pageSize) : mapped.slice(0, pageSize),
    };
  }

  function searchTasks(actor, query = '', params = {}, { paginate = true } = {}) {
    const needle = query.toLowerCase();
    const today = new Date().toISOString().slice(0, 10);
    const projectId = toInt(params.project);
    const teamId = toInt(params.team);
    const assigneeId = toInt(params.assignee);
    const creatorId = toInt(params.creator);
    const statuses = toList(params.status);
    const priorities = toList(params.priority);
    const tags = toList(params.tags).map((t) => t.toLowerCase());
    const dueFrom = toDateStr(params.due_from);
    const dueTo = toDateStr(params.due_to);
    const createdFrom = toDateStr(params.created_from);
    const createdTo = toDateStr(params.created_to);
    const overdue = toBool(params.overdue);
    const completed = toBool(params.completed);
    const unassigned = toBool(params.unassigned);

    let rows = tasksStore.listTasks({ organization: actor.organization, pageSize: 2000 }).results || [];
    if (needle) {
      rows = rows.filter(
        (t) =>
          String(t.title || '').toLowerCase().includes(needle) ||
          String(t.task_key || '').toLowerCase().includes(needle) ||
          String(t.description || '').toLowerCase().includes(needle) ||
          String(t.project_details?.name || '').toLowerCase().includes(needle)
      );
    }
    if (projectId) rows = rows.filter((t) => Number(t.project) === projectId);
    if (teamId) rows = rows.filter((t) => Number(t.team) === teamId);
    if (assigneeId) rows = rows.filter((t) => Number(t.assignee) === assigneeId);
    if (creatorId) rows = rows.filter((t) => Number(t.created_by) === creatorId);
    if (statuses.length) rows = rows.filter((t) => statuses.includes(t.status));
    if (priorities.length) rows = rows.filter((t) => priorities.includes(t.priority));
    if (dueFrom) rows = rows.filter((t) => t.due_date && t.due_date >= dueFrom);
    if (dueTo) rows = rows.filter((t) => t.due_date && t.due_date <= dueTo);
    if (createdFrom) rows = rows.filter((t) => String(t.created_at || '').slice(0, 10) >= createdFrom);
    if (createdTo) rows = rows.filter((t) => String(t.created_at || '').slice(0, 10) <= createdTo);
    if (overdue) rows = rows.filter((t) => t.due_date && t.due_date < today && t.status !== 'done' && t.status !== 'cancelled');
    if (completed) rows = rows.filter((t) => t.status === 'done');
    if (unassigned) rows = rows.filter((t) => !t.assignee);
    if (tags.length) {
      rows = rows.filter((t) => {
        const taskTags = (t.tags || []).map((tg) => String(tg.name || tg).toLowerCase());
        return tags.some((tg) => taskTags.includes(tg));
      });
    }

    const sortBy = params.sort_by || 'relevance';
    const dir = params.sort_order === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title) * dir;
      if (sortBy === 'due_date') return String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')) * dir;
      if (sortBy === 'priority') return ((PRIORITY_WEIGHT[a.priority] || 0) - (PRIORITY_WEIGHT[b.priority] || 0)) * dir;
      if (sortBy === 'status') return String(a.status || '').localeCompare(String(b.status || '')) * dir;
      if (sortBy === 'created_at') return String(a.created_at || '').localeCompare(String(b.created_at || '')) * dir;
      return String(b.updated_at || b.created_at || '').localeCompare(String(a.updated_at || a.created_at || ''));
    });

    const { page, pageSize, offset } = parsePagination(params);
    const sliced = paginate ? rows.slice(offset, offset + pageSize) : rows.slice(0, pageSize);
    return {
      count: rows.length,
      page,
      page_size: pageSize,
      results: sliced.map((t) => ({
        id: t.id,
        type: 'tasks',
        title: t.title,
        task_key: t.task_key,
        status: t.status,
        priority: t.priority,
        assignee_name: t.assignee_details?.full_name || 'Unassigned',
        project_name: t.project_details?.name || null,
        project_id: t.project,
        team_name: t.team_details?.name || null,
        due_date: t.due_date || null,
        is_overdue: Boolean(t.due_date && t.due_date < today && t.status !== 'done' && t.status !== 'cancelled'),
        tags: (t.tags || []).map((tg) => tg.name || tg),
        url: `/tasks/${t.id}`,
      })),
    };
  }

  function searchTeams(actor, query = '', params = {}, { paginate = true } = {}) {
    const needle = query.toLowerCase();
    const department = String(params.department || '').trim().toLowerCase();
    const leaderId = toInt(params.leader);
    const status = String(params.status || '').trim();
    const minSize = params.min_size !== undefined && params.min_size !== '' ? Number(params.min_size) : null;
    const maxSize = params.max_size !== undefined && params.max_size !== '' ? Number(params.max_size) : null;

    let mapped = (teamsStore.getRawTeamsByOrganization(actor.organization) || []).map((team) => {
      let memberCount = 0;
      try {
        memberCount = (teamsStore.listMembers(team.id).results || []).length;
      } catch {
        memberCount = 0;
      }
      const leader = team.leader ? organizationsStore.getRawMembershipById(team.leader) : null;
      return {
        id: team.id,
        type: 'teams',
        title: team.name,
        department: team.department || '',
        description: team.description || '',
        leader_id: team.leader || null,
        leader_name: leader?.full_name || 'Unassigned',
        member_count: memberCount,
        status: team.status || 'active',
        created_at: team.created_at,
        url: `/teams/${team.id}`,
      };
    });

    if (needle) {
      mapped = mapped.filter(
        (t) =>
          t.title.toLowerCase().includes(needle) ||
          t.department.toLowerCase().includes(needle) ||
          t.description.toLowerCase().includes(needle)
      );
    }
    if (department) mapped = mapped.filter((t) => t.department.toLowerCase().includes(department));
    if (leaderId) mapped = mapped.filter((t) => Number(t.leader_id) === leaderId);
    if (status) mapped = mapped.filter((t) => t.status === status);
    if (Number.isFinite(minSize)) mapped = mapped.filter((t) => t.member_count >= minSize);
    if (Number.isFinite(maxSize)) mapped = mapped.filter((t) => t.member_count <= maxSize);

    const sortBy = params.sort_by || 'relevance';
    const dir = params.sort_order === 'desc' ? -1 : 1;
    mapped.sort((a, b) => {
      if (sortBy === 'member_count') return (a.member_count - b.member_count) * dir;
      if (sortBy === 'created_at') return String(a.created_at || '').localeCompare(String(b.created_at || '')) * dir;
      return a.title.localeCompare(b.title) * dir;
    });

    const { page, pageSize, offset } = parsePagination(params);
    return {
      count: mapped.length,
      page,
      page_size: pageSize,
      results: paginate ? mapped.slice(offset, offset + pageSize) : mapped.slice(0, pageSize),
    };
  }

  function searchEmployees(actor, query = '', params = {}, { paginate = true } = {}) {
    const needle = query.toLowerCase();
    const department = String(params.department || '').trim().toLowerCase();
    const jobTitle = String(params.job_title || '').trim().toLowerCase();
    const teamId = toInt(params.team);
    const status = String(params.status || '').trim();
    const roles = toList(params.role);
    const joinedFrom = toDateStr(params.joined_from);
    const joinedTo = toDateStr(params.joined_to);

    const teamMemberships = new Map();
    for (const team of teamsStore.getRawTeamsByOrganization(actor.organization) || []) {
      try {
        for (const tm of teamsStore.listMembers(team.id).results || []) {
          const mid = Number(tm.organization_membership || tm.employee || tm.id);
          if (!teamMemberships.has(mid)) teamMemberships.set(mid, []);
          teamMemberships.get(mid).push({ id: team.id, name: team.name });
        }
      } catch {
        // Ignore empty teams
      }
    }

    let rows = organizationsStore.getRawMembersByOrganization(actor.organization) || [];
    if (needle) {
      rows = rows.filter((emp) => {
        const hit =
          String(emp.full_name || '').toLowerCase().includes(needle) ||
          String(emp.job_title || '').toLowerCase().includes(needle) ||
          String(emp.department || '').toLowerCase().includes(needle) ||
          String(emp.email || '').toLowerCase().includes(needle);
        if (hit) return true;
        return canViewEmployeeId(actor, emp) && String(emp.employee_id || '').toLowerCase().includes(needle);
      });
    }
    if (department) rows = rows.filter((e) => String(e.department || '').toLowerCase().includes(department));
    if (jobTitle) rows = rows.filter((e) => String(e.job_title || '').toLowerCase().includes(jobTitle));
    if (status) rows = rows.filter((e) => e.status === status);
    if (roles.length) rows = rows.filter((e) => roles.includes(e.role));
    if (joinedFrom) rows = rows.filter((e) => e.joined_at && e.joined_at >= joinedFrom);
    if (joinedTo) rows = rows.filter((e) => e.joined_at && e.joined_at <= joinedTo);
    if (teamId) {
      rows = rows.filter((e) => (teamMemberships.get(Number(e.id)) || []).some((t) => t.id === teamId));
    }

    const sortBy = params.sort_by || 'full_name';
    const dir = params.sort_order === 'desc' ? -1 : 1;
    rows.sort((a, b) => {
      if (sortBy === 'joined_at') return String(a.joined_at || '').localeCompare(String(b.joined_at || '')) * dir;
      if (sortBy === 'department') return String(a.department || '').localeCompare(String(b.department || '')) * dir;
      if (sortBy === 'role') return String(a.role || '').localeCompare(String(b.role || '')) * dir;
      return String(a.full_name || '').localeCompare(String(b.full_name || '')) * dir;
    });

    const { page, pageSize, offset } = parsePagination(params);
    const sliced = paginate ? rows.slice(offset, offset + pageSize) : rows.slice(0, pageSize);
    return {
      count: rows.length,
      page,
      page_size: pageSize,
      results: sliced.map((emp) => ({
        id: emp.id,
        type: 'employees',
        title: emp.full_name,
        job_title: emp.job_title,
        department: emp.department,
        role: emp.role,
        status: emp.status,
        employee_id: canViewEmployeeId(actor, emp) ? emp.employee_id : null,
        joined_at: emp.joined_at || null,
        teams: (teamMemberships.get(Number(emp.id)) || []).map((t) => t.name),
        url: `/organization/employees/${emp.id}`,
      })),
    };
  }

  function searchConversations(actor, query = '', limit = 10) {
    const needle = query.toLowerCase();
    const { conversations } = chatStore.searchAccessibleMessagesAndAttachments(
      { organization: actor.organization },
      actor.id
    );
    const matched = needle
      ? conversations.filter(
          (c) =>
            String(c.name || '').toLowerCase().includes(needle) ||
            String(c.description || '').toLowerCase().includes(needle)
        )
      : conversations;
    return {
      count: matched.length,
      results: matched.slice(0, limit).map((c) => ({
        id: c.id,
        type: 'conversations',
        title: c.name || 'Direct Conversation',
        conversation_type: c.conversation_type,
        description: makeSnippet(c.description, query),
        url: `/messages/${c.id}`,
      })),
    };
  }

  function searchMessages(actor, query = '', params = {}, { paginate = true } = {}) {
    const needle = query.toLowerCase();
    const convId = toInt(params.conversation);
    const senderId = toInt(params.sender);
    const msgType = String(params.message_type || '').trim().toUpperCase();
    const hasAttachments = toBool(params.has_attachments);
    const dateFrom = toDateStr(params.date_from);
    const dateTo = toDateStr(params.date_to);

    let { messages } = chatStore.searchAccessibleMessagesAndAttachments(
      { organization: actor.organization },
      actor.id
    );
    if (needle) messages = messages.filter((m) => String(m.content || '').toLowerCase().includes(needle));
    if (convId) messages = messages.filter((m) => Number(m.conversation) === convId);
    if (senderId) messages = messages.filter((m) => Number(m.sender) === senderId);
    if (msgType) messages = messages.filter((m) => m.message_type === msgType);
    if (hasAttachments) messages = messages.filter((m) => m.attachment_count > 0);
    if (dateFrom) messages = messages.filter((m) => String(m.created_at || '').slice(0, 10) >= dateFrom);
    if (dateTo) messages = messages.filter((m) => String(m.created_at || '').slice(0, 10) <= dateTo);

    messages.sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
    const { page, pageSize, offset } = parsePagination(params);
    const sliced = paginate ? messages.slice(offset, offset + pageSize) : messages.slice(0, pageSize);
    return {
      count: messages.length,
      page,
      page_size: pageSize,
      results: sliced.map((m) => ({
        id: m.id,
        type: 'messages',
        title: m.conversation_name || 'Direct Conversation',
        snippet: makeSnippet(m.content, query),
        sender_name: m.sender_details?.full_name || 'System',
        conversation_id: m.conversation,
        conversation_name: m.conversation_name || 'Direct Conversation',
        message_type: m.message_type,
        has_attachments: m.attachment_count > 0,
        created_at: m.created_at,
        url: `/messages/${m.conversation}`,
      })),
    };
  }

  function searchMeetings(actor, query = '', params = {}, { paginate = true } = {}) {
    const needle = query.toLowerCase();
    const eventType = String(params.event_type || '').trim().toUpperCase();
    const status = String(params.status || '').trim().toUpperCase();
    const projectId = toInt(params.project);
    const teamId = toInt(params.team);
    const dateFrom = toDateStr(params.date_from);
    const dateTo = toDateStr(params.date_to);

    let rows = calendarStore.listEvents({ organization: actor.organization }, actor.id).results || [];
    if (needle) {
      rows = rows.filter(
        (ev) =>
          String(ev.title || '').toLowerCase().includes(needle) ||
          String(ev.description || '').toLowerCase().includes(needle) ||
          String(ev.agenda || '').toLowerCase().includes(needle) ||
          String(ev.location || '').toLowerCase().includes(needle)
      );
    }
    if (eventType) rows = rows.filter((ev) => ev.event_type === eventType);
    if (status) rows = rows.filter((ev) => ev.status === status);
    if (projectId) rows = rows.filter((ev) => Number(ev.related_project) === projectId);
    if (teamId) rows = rows.filter((ev) => Number(ev.related_team) === teamId);
    if (dateFrom) rows = rows.filter((ev) => String(ev.start_datetime || '').slice(0, 10) >= dateFrom);
    if (dateTo) rows = rows.filter((ev) => String(ev.start_datetime || '').slice(0, 10) <= dateTo);

    rows.sort((a, b) => String(b.start_datetime || '').localeCompare(String(a.start_datetime || '')));
    const { page, pageSize, offset } = parsePagination(params);
    const sliced = paginate ? rows.slice(offset, offset + pageSize) : rows.slice(0, pageSize);
    return {
      count: rows.length,
      page,
      page_size: pageSize,
      results: sliced.map((ev) => ({
        id: ev.id,
        type: 'meetings',
        title: ev.title,
        event_type: ev.event_type,
        status: ev.status,
        start_datetime: ev.start_datetime,
        related_project_name: ev.related_project_details?.name || null,
        related_team_name: ev.related_team_details?.name || null,
        url: `/calendar/events/${ev.id}`,
      })),
    };
  }

  function searchFiles(actor, query = '', params = {}, { paginate = true } = {}) {
    const needle = query.toLowerCase();
    const fileType = String(params.file_type || '').trim().toLowerCase().replace(/^\./, '');
    const uploaderId = toInt(params.uploader);
    const projectId = toInt(params.project);
    const taskId = toInt(params.task);
    const convId = toInt(params.conversation);
    const dateFrom = toDateStr(params.date_from);
    const dateTo = toDateStr(params.date_to);

    let items = [];
    if (!convId) {
      for (const a of tasksStore.listAttachmentsByOrganization(actor.organization)) {
        if (projectId && Number(a.project_id) !== projectId) continue;
        if (taskId && Number(a.task_id) !== taskId) continue;
        items.push({
          id: `task-${a.id}`,
          type: 'files',
          source: 'task',
          title: a.original_filename,
          original_filename: a.original_filename,
          file_type: a.original_filename.includes('.') ? a.original_filename.split('.').pop().toLowerCase() : 'file',
          file_size: a.file_size,
          uploaded_by: a.uploaded_by,
          uploaded_by_name: a.uploaded_by_name,
          uploaded_at: a.uploaded_at,
          related_label: a.task_key,
          url: `/tasks/${a.task_id}`,
          download_url: a.download_url,
        });
      }
    }
    if (!projectId && !taskId) {
      const { attachments } = chatStore.searchAccessibleMessagesAndAttachments(
        { organization: actor.organization },
        actor.id
      );
      for (const a of attachments) {
        if (convId && Number(a.conversation_id) !== convId) continue;
        items.push({
          id: `chat-${a.id}`,
          type: 'files',
          source: 'chat',
          title: a.original_filename,
          original_filename: a.original_filename,
          file_type: a.mime_type || 'file',
          file_size: a.file_size,
          uploaded_by: a.uploaded_by,
          uploaded_by_name: a.uploaded_by_name,
          uploaded_at: a.uploaded_at,
          related_label: a.conversation_name,
          url: `/messages/${a.conversation_id}`,
          download_url: a.download_url,
        });
      }
    }

    if (needle) {
      items = items.filter(
        (f) =>
          f.original_filename.toLowerCase().includes(needle) ||
          String(f.related_label || '').toLowerCase().includes(needle)
      );
    }
    if (fileType) {
      items = items.filter(
        (f) => f.file_type.toLowerCase().includes(fileType) || f.original_filename.toLowerCase().endsWith(fileType)
      );
    }
    if (uploaderId) items = items.filter((f) => Number(f.uploaded_by) === uploaderId);
    if (dateFrom) items = items.filter((f) => String(f.uploaded_at || '').slice(0, 10) >= dateFrom);
    if (dateTo) items = items.filter((f) => String(f.uploaded_at || '').slice(0, 10) <= dateTo);

    items.sort((a, b) => String(b.uploaded_at || '').localeCompare(String(a.uploaded_at || '')));
    const { page, pageSize, offset } = parsePagination(params);
    return {
      count: items.length,
      page,
      page_size: pageSize,
      results: paginate ? items.slice(offset, offset + pageSize) : items.slice(0, pageSize),
    };
  }

  function searchNotifications(actor, query = '', limit = 10) {
    const needle = query.toLowerCase();
    const res = notificationsStore.listNotifications({ organization: actor.organization, search: query }, actor.id);
    const items = (res.results || []).filter(
      (n) => !needle || String(n.title || '').toLowerCase().includes(needle) || String(n.message || '').toLowerCase().includes(needle)
    );
    return {
      count: items.length,
      results: items.slice(0, limit).map((n) => ({
        id: n.id,
        type: 'notifications',
        title: n.title,
        description: makeSnippet(n.message, query),
        category: n.category,
        created_at: n.created_at,
        url: n.action_url || '/notifications',
      })),
    };
  }

  function searchActivity(actor, query = '', limit = 10) {
    const needle = query.toLowerCase();
    const res = notificationsStore.buildActivityFeed({ organization: actor.organization }, actor.id);
    const items = (res.results || []).filter(
      (a) =>
        !needle ||
        String(a.description || '').toLowerCase().includes(needle) ||
        String(a.actor_name || '').toLowerCase().includes(needle)
    );
    return {
      count: items.length,
      results: items.slice(0, limit).map((a) => ({
        id: a.id,
        type: 'activity',
        title: a.description,
        actor_name: a.actor_name || 'System',
        category: a.category,
        created_at: a.created_at,
        url: a.action_url || '/activity',
      })),
    };
  }

  function enrichSaved(item, actor) {
    const owner = organizationsStore.getRawMembershipById(item.organization_membership);
    return {
      ...item,
      owner_name: owner?.full_name || 'Member',
      is_owner: Number(item.organization_membership) === Number(actor.id),
    };
  }

  function runGlobal(actor, query, { shouldRecord = true, perCategory = 5 } = {}) {
    if (shouldRecord && query) recordHistory(actor, query, 'all');
    const categories = {
      projects: searchProjects(actor, query, { page_size: perCategory }, { paginate: false }),
      tasks: searchTasks(actor, query, { page_size: perCategory }, { paginate: false }),
      teams: searchTeams(actor, query, { page_size: perCategory }, { paginate: false }),
      employees: searchEmployees(actor, query, { page_size: perCategory }, { paginate: false }),
      organizations: searchOrganizations(actor, query, perCategory),
      conversations: searchConversations(actor, query, perCategory),
      messages: searchMessages(actor, query, { page_size: perCategory }, { paginate: false }),
      meetings: searchMeetings(actor, query, { page_size: perCategory }, { paginate: false }),
      files: searchFiles(actor, query, { page_size: perCategory }, { paginate: false }),
      notifications: searchNotifications(actor, query, perCategory),
      activity: searchActivity(actor, query, perCategory),
    };
    const total_count = Object.values(categories).reduce((acc, s) => acc + s.count, 0);
    return { query, total_count, generated_at: new Date().toISOString(), categories };
  }

  return {
    globalSearch(params = {}, actorId = null, { perCategory = 5, shouldRecord = true } = {}) {
      const actor = resolveActor(actorId, params.organization || params.organization_id);
      const q = sanitizeQuery(params.q);
      return runGlobal(actor, q, { shouldRecord: shouldRecord && Boolean(q), perCategory });
    },

    getSuggestions(params = {}, actorId = null) {
      const actor = resolveActor(actorId, params.organization || params.organization_id);
      const q = sanitizeQuery(params.q);
      const data = runGlobal(actor, q, { shouldRecord: false, perCategory: 4 });
      const recent = state.history
        .filter((h) => h.organization === actor.organization && h.organization_membership === actor.id)
        .slice(0, 6);
      return {
        query: q,
        total_count: data.total_count,
        suggestions: {
          projects: data.categories.projects.results,
          tasks: data.categories.tasks.results,
          teams: data.categories.teams.results,
          employees: data.categories.employees.results,
          messages: data.categories.messages.results,
          meetings: data.categories.meetings.results,
          files: data.categories.files.results,
        },
        recent_searches: recent,
      };
    },

    searchCategory(category, params = {}, actorId = null) {
      const actor = resolveActor(actorId, params.organization || params.organization_id);
      const q = sanitizeQuery(params.q);
      if (q) recordHistory(actor, q, category);
      switch (category) {
        case 'projects': return searchProjects(actor, q, params);
        case 'tasks': return searchTasks(actor, q, params);
        case 'teams': return searchTeams(actor, q, params);
        case 'employees': return searchEmployees(actor, q, params);
        case 'messages': return searchMessages(actor, q, params);
        case 'meetings': return searchMeetings(actor, q, params);
        case 'files': return searchFiles(actor, q, params);
        default: throw new ApiError(400, `Unsupported search category: ${category}`);
      }
    },

    listSavedSearches(params = {}, actorId = null) {
      const actor = resolveActor(actorId, params.organization || params.organization_id);
      const searchType = String(params.search_type || '').trim();
      let rows = state.savedSearches.filter(
        (s) =>
          s.organization === actor.organization &&
          (s.organization_membership === actor.id || s.is_shared)
      );
      if (searchType) rows = rows.filter((s) => s.search_type === searchType);
      return { count: rows.length, results: rows.map((s) => enrichSaved(s, actor)) };
    },

    createSavedSearch(payload = {}, actorId = null) {
      const actor = resolveActor(actorId, payload.organization);
      const name = String(payload.name || '').trim();
      if (!name) throw new ApiError(400, 'Saved search name is required.');
      const searchType = VALID_SEARCH_TYPES.has(payload.search_type) ? payload.search_type : 'all';
      const isShared = Boolean(payload.is_shared);
      if (isShared && !PRIVILEGED_ROLES.has(actor.role)) {
        throw new ApiError(403, 'Only admins, project managers, and team leads can share saved searches.');
      }
      const filters = validateSavedFilters(searchType, payload.filters || {});
      const sortBy = validateSortBy(searchType, payload.sort_by || 'relevance');
      const sortOrder = payload.sort_order === 'asc' ? 'asc' : 'desc';
      const now = new Date().toISOString();
      const row = {
        id: state.nextSavedId++,
        organization: actor.organization,
        organization_membership: actor.id,
        name: name.slice(0, 120),
        search_type: searchType,
        query: sanitizeQuery(payload.query),
        filters,
        sort_by: sortBy,
        sort_order: sortOrder,
        is_shared: isShared,
        created_at: now,
        updated_at: now,
      };
      state.savedSearches.unshift(row);
      save();
      return enrichSaved(row, actor);
    },

    getSavedSearch(id, actorId = null) {
      const row = state.savedSearches.find((s) => s.id === Number(id));
      if (!row) throw new ApiError(404, 'Saved search not found.');
      const actor = resolveActor(actorId, row.organization);
      if (row.organization_membership !== actor.id && !row.is_shared) {
        throw new ApiError(403, 'You do not have permission to view this saved search.');
      }
      return enrichSaved(row, actor);
    },

    updateSavedSearch(id, payload = {}, actorId = null) {
      const row = state.savedSearches.find((s) => s.id === Number(id));
      if (!row) throw new ApiError(404, 'Saved search not found.');
      const actor = resolveActor(actorId, row.organization);
      if (row.organization_membership !== actor.id && actor.role !== 'organization_admin') {
        throw new ApiError(403, 'Only the owner or an organization admin can modify this saved search.');
      }
      const nextType = payload.search_type && VALID_SEARCH_TYPES.has(payload.search_type) ? payload.search_type : row.search_type;
      if (payload.is_shared === true && !PRIVILEGED_ROLES.has(actor.role)) {
        throw new ApiError(403, 'Only admins, project managers, and team leads can share saved searches.');
      }
      if (payload.name !== undefined) {
        const trimmed = String(payload.name).trim();
        if (!trimmed) throw new ApiError(400, 'Saved search name cannot be empty.');
        row.name = trimmed.slice(0, 120);
      }
      row.search_type = nextType;
      if (payload.query !== undefined) row.query = sanitizeQuery(payload.query);
      if (payload.filters !== undefined) row.filters = validateSavedFilters(nextType, payload.filters);
      if (payload.sort_by !== undefined) row.sort_by = validateSortBy(nextType, payload.sort_by);
      if (payload.sort_order !== undefined) row.sort_order = payload.sort_order === 'asc' ? 'asc' : 'desc';
      if (payload.is_shared !== undefined) row.is_shared = Boolean(payload.is_shared);
      row.updated_at = new Date().toISOString();
      save();
      return enrichSaved(row, actor);
    },

    deleteSavedSearch(id, actorId = null) {
      const idx = state.savedSearches.findIndex((s) => s.id === Number(id));
      if (idx === -1) throw new ApiError(404, 'Saved search not found.');
      const row = state.savedSearches[idx];
      const actor = resolveActor(actorId, row.organization);
      if (row.organization_membership !== actor.id && actor.role !== 'organization_admin') {
        throw new ApiError(403, 'Only the owner or an organization admin can delete this saved search.');
      }
      state.savedSearches.splice(idx, 1);
      save();
    },

    runSavedSearch(id, actorId = null) {
      const saved = this.getSavedSearch(id, actorId);
      const actor = resolveActor(actorId, saved.organization);
      const merged = {
        ...(saved.filters || {}),
        sort_by: saved.sort_by,
        sort_order: saved.sort_order,
      };
      const data = ['projects', 'tasks', 'teams', 'employees', 'messages', 'meetings', 'files'].includes(saved.search_type)
        ? this.searchCategory(saved.search_type, { ...merged, q: saved.query }, actor.id)
        : runGlobal(actor, saved.query, { shouldRecord: false });
      return { saved_search: saved, data };
    },

    listHistory(params = {}, actorId = null) {
      const actor = resolveActor(actorId, params.organization || params.organization_id);
      const rows = state.history
        .filter((h) => h.organization === actor.organization && h.organization_membership === actor.id)
        .slice(0, 30);
      return { count: rows.length, results: rows };
    },

    deleteHistoryItem(id, actorId = null) {
      const idx = state.history.findIndex((h) => h.id === Number(id));
      if (idx === -1) throw new ApiError(404, 'Search history item not found.');
      const row = state.history[idx];
      const actor = resolveActor(actorId, row.organization);
      if (row.organization_membership !== actor.id) {
        throw new ApiError(403, 'You can only manage your own search history.');
      }
      state.history.splice(idx, 1);
      save();
    },

    clearHistory(params = {}, actorId = null) {
      const actor = resolveActor(actorId, params.organization || params.organization_id);
      const before = state.history.length;
      state.history = state.history.filter(
        (h) => !(h.organization === actor.organization && h.organization_membership === actor.id)
      );
      save();
      return { deleted: before - state.history.length };
    },
  };
}
