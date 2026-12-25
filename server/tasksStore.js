import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ApiError } from './organizationsStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_TASKS_FILE = path.resolve(__dirname, '..', 'data', 'tasks.store.json');
const DEFAULT_UPLOADS_DIR = path.resolve(__dirname, '..', 'data', 'uploads');

export const TASK_STATUSES = [
  'backlog',
  'todo',
  'in_progress',
  'in_review',
  'done',
  'cancelled',
];

export const TASK_STATUS_LABELS = {
  backlog: 'Backlog',
  todo: 'Todo',
  in_progress: 'In Progress',
  in_review: 'In Review',
  done: 'Done',
  cancelled: 'Cancelled',
};

export const TASK_PRIORITIES = ['low', 'medium', 'high', 'critical'];

export const TASK_PRIORITY_LABELS = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
};

const PRIORITY_RANK = { critical: 4, high: 3, medium: 2, low: 1 };

export const ALLOWED_ATTACHMENT_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.txt',
  '.md',
  '.csv',
  '.json',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.zip',
]);

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB

const TAG_PALETTE = ['#2563EB', '#7C3AED', '#059669', '#D97706', '#DC2626', '#0891B2', '#475569'];

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function addDaysIso(days) {
  return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
}

function isValidIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function colorForTag(name) {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % TAG_PALETTE.length;
  }
  return TAG_PALETTE[Math.abs(hash) % TAG_PALETTE.length];
}

function buildSeedState(organizationsStore, teamsStore, projectsStore) {
  const orgsData = organizationsStore.listOrganizations();
  const primaryOrg =
    orgsData.results.find((o) => o.id === 1) ||
    orgsData.results[orgsData.results.length - 1];

  if (!primaryOrg) {
    return {
      nextTaskId: 1,
      nextTagId: 1,
      nextCommentId: 1,
      nextAttachmentId: 1,
      nextActivityId: 1,
      tasks: [],
      tags: [],
      tagAssignments: [],
      comments: [],
      attachments: [],
      activities: [],
    };
  }

  const orgMembers = organizationsStore.getRawMembersByOrganization(primaryOrg.id);
  const byCode = (code) => orgMembers.find((m) => m.employee_id === code)?.id || null;
  const orgProjects = projectsStore.getRawProjectsByOrganization(primaryOrg.id);
  const projById = (id) => orgProjects.find((p) => p.id === id) || orgProjects[0];

  const tags = [
    { id: 1, organization: primaryOrg.id, name: 'Backend', color: '#2563EB' },
    { id: 2, organization: primaryOrg.id, name: 'Frontend', color: '#7C3AED' },
    { id: 3, organization: primaryOrg.id, name: 'API', color: '#0891B2' },
    { id: 4, organization: primaryOrg.id, name: 'Design System', color: '#D97706' },
    { id: 5, organization: primaryOrg.id, name: 'QA', color: '#059669' },
    { id: 6, organization: primaryOrg.id, name: 'Security', color: '#DC2626' },
    { id: 7, organization: primaryOrg.id, name: 'Analytics', color: '#475569' },
  ];

  const seedDefs = [
    { proj: 1, key: 'TEAM-001-001', title: 'Configure gateway rate-limiting middleware', assignee: 'TF-1003', status: 'in_progress', priority: 'critical', start: addDaysIso(-12), due: addDaysIso(2), est: 16, act: 10, tags: [1, 3, 6], desc: 'Implement token-bucket throttling per organization key with graceful 429 retry headers.' },
    { proj: 1, key: 'TEAM-001-002', title: 'Benchmark p95 latency on staging cluster', assignee: 'TF-1011', status: 'in_review', priority: 'high', start: addDaysIso(-6), due: addDaysIso(5), est: 10, act: 8, tags: [1, 5], desc: 'Run 200 RPS synthetic traffic against staging nodes and compare against legacy baseline.' },
    { proj: 1, key: 'TEAM-001-003', title: 'Audit upstream CORS allowlist rules', assignee: 'TF-1006', status: 'done', priority: 'high', start: addDaysIso(-20), due: addDaysIso(-5), est: 6, act: 5, tags: [1, 6], desc: 'Verify explicit origin allowlists and remove wildcard headers across all microservices.' },
    { proj: 1, key: 'TEAM-001-004', title: 'Document rollback playbook for cutover', assignee: 'TF-1001', status: 'todo', priority: 'high', start: addDaysIso(-2), due: addDaysIso(0), est: 5, act: 1, tags: [1], desc: 'Write step-by-step DNS revert procedure and post-rollback smoke check checklist.' },
    { proj: 1, key: 'TEAM-001-005', title: 'Provision shadow traffic mirroring job', assignee: 'TF-1006', status: 'backlog', priority: 'medium', start: addDaysIso(1), due: addDaysIso(14), est: 12, act: 0, tags: [1, 3], desc: 'Duplicate read-only production GET requests to verify response parity.' },
    { proj: 2, key: 'TEAM-002-001', title: 'Refactor data table spacing & mobile scroll', assignee: 'TF-1002', status: 'in_progress', priority: 'high', start: addDaysIso(-5), due: addDaysIso(3), est: 12, act: 7, tags: [2, 4], desc: 'Standardize compact cell padding, sticky headers, and touch scrolling across all tables.' },
    { proj: 2, key: 'TEAM-002-002', title: 'Publish typography and surface token spec', assignee: 'TF-1004', status: 'done', priority: 'medium', start: addDaysIso(-25), due: addDaysIso(-10), est: 8, act: 8, tags: [4], desc: 'Finalize Plus Jakarta Sans, DM Sans, and slate elevation tokens for shared components.' },
    { proj: 2, key: 'TEAM-002-003', title: 'Run keyboard accessibility audit on modals', assignee: 'TF-1009', status: 'in_review', priority: 'medium', start: addDaysIso(-4), due: addDaysIso(1), est: 6, act: 4, tags: [2, 4, 5], desc: 'Verify Escape handling, focus restoration, and aria-modal labels in all dialogs.' },
    { proj: 2, key: 'TEAM-002-004', title: 'Replace legacy form helper tooltips', assignee: 'TF-1001', status: 'todo', priority: 'low', start: addDaysIso(0), due: addDaysIso(7), est: 4, act: 0, tags: [2, 4], desc: 'Swap inline tooltips with accessible inline helper copy beneath inputs.' },
    { proj: 3, key: 'TEAM-003-001', title: 'Define executive KPI export schema', assignee: 'TF-1010', status: 'backlog', priority: 'medium', start: addDaysIso(2), due: addDaysIso(18), est: 8, act: 0, tags: [7, 3], desc: 'Align CSV and JSON export fields with leadership quarterly review templates.' },
    { proj: 3, key: 'TEAM-003-002', title: 'Interview Operations stakeholders for metrics', assignee: 'TF-1007', status: 'todo', priority: 'medium', start: addDaysIso(-1), due: addDaysIso(4), est: 6, act: 1, tags: [7], desc: 'Capture reporting cadence and drill-down filters required by department leads.' },
    { proj: 4, key: 'TEAM-004-001', title: 'Fix flaky Playwright selector in team transfer', assignee: 'TF-1005', status: 'in_progress', priority: 'high', start: addDaysIso(-14), due: addDaysIso(-3), est: 8, act: 6, tags: [5], desc: 'Replace broad regex locator with scoped navigation container assertions.' },
    { proj: 4, key: 'TEAM-004-002', title: 'Legacy Selenium grid migration spike', assignee: 'TF-1005', status: 'cancelled', priority: 'low', start: addDaysIso(-30), due: addDaysIso(-15), est: 10, act: 2, tags: [5], desc: 'Cancelled in favor of consolidating end-to-end tests on Playwright CLI.' },
    { proj: 5, key: 'TEAM-005-001', title: 'Finalize workspace onboarding checklist', assignee: 'TF-1001', status: 'done', priority: 'low', start: addDaysIso(-40), due: addDaysIso(-22), est: 5, act: 5, tags: [2, 4], desc: 'Completed guided setup copy for new organizations and teams.' },
  ];

  const colCounts = new Map();
  const tasks = [];
  const tagAssignments = [];
  const activities = [];
  let nextActivityId = 1;

  seedDefs.forEach((def, index) => {
    const project = projById(def.proj);
    if (!project) return;
    const pos = colCounts.get(def.status) || 0;
    colCounts.set(def.status, pos + 1);
    const id = index + 1;
    const createdAt = new Date(Date.now() - (seedDefs.length - index) * 86400000).toISOString();
    const updatedAt = new Date(Date.now() - (seedDefs.length - index) * 21600000).toISOString();
    const assigneeId = byCode(def.assignee);

    tasks.push({
      id,
      organization: primaryOrg.id,
      project: project.id,
      team: project.team || null,
      title: def.title,
      task_key: def.key,
      description: def.desc,
      assignee: assigneeId,
      created_by: byCode('TF-1001'),
      priority: def.priority,
      status: def.status,
      position: pos,
      start_date: def.start,
      due_date: def.due,
      estimated_hours: def.est,
      actual_hours: def.act,
      created_at: createdAt,
      updated_at: updatedAt,
    });

    for (const tagId of def.tags) {
      tagAssignments.push({ task: id, tag: tagId });
    }

    activities.push({
      id: nextActivityId++,
      task: id,
      actor: byCode('TF-1001'),
      action: 'task_created',
      description: `Created task ${def.key}: ${def.title}`,
      created_at: createdAt,
    });
  });

  const comments = [
    {
      id: 1,
      task: 1,
      author: byCode('TF-1003'),
      content: 'Burst limits verified at 120 req/min per org key. Moving on to Retry-After header tuning.',
      created_at: new Date(Date.now() - 3600000 * 14).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 14).toISOString(),
    },
    {
      id: 2,
      task: 1,
      author: byCode('TF-1001'),
      content: 'Looks great — please include a summary table of limit tiers in the staging notes.',
      created_at: new Date(Date.now() - 3600000 * 5).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 5).toISOString(),
    },
    {
      id: 3,
      task: 6,
      author: byCode('TF-1002'),
      content: 'Tightened horizontal padding across ProjectTable and confirmed zero overflow at 1440px.',
      created_at: new Date(Date.now() - 3600000 * 8).toISOString(),
      updated_at: new Date(Date.now() - 3600000 * 8).toISOString(),
    },
  ];

  return {
    nextTaskId: tasks.length + 1,
    nextTagId: tags.length + 1,
    nextCommentId: comments.length + 1,
    nextAttachmentId: 1,
    nextActivityId,
    tasks,
    tags,
    tagAssignments,
    comments,
    attachments: [],
    activities: activities.reverse(),
  };
}

export function createTasksStore(
  organizationsStore,
  teamsStore,
  projectsStore,
  filePath = DEFAULT_TASKS_FILE,
  { persist = true, uploadsDir = DEFAULT_UPLOADS_DIR } = {}
) {
  let state;

  function load() {
    if (persist && fs.existsSync(filePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (parsed && Array.isArray(parsed.tasks)) {
          return parsed;
        }
      } catch {
        // Fallback to seed
      }
    }
    const seeded = buildSeedState(organizationsStore, teamsStore, projectsStore);
    if (persist) {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, JSON.stringify(seeded, null, 2), 'utf8');
    }
    return seeded;
  }

  function save() {
    if (!persist) return;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf8');
  }

  function recordActivity(taskId, action, description, actorId = null) {
    state.activities.unshift({
      id: state.nextActivityId++,
      task: taskId,
      actor: actorId ? Number(actorId) : null,
      action,
      description: String(description || '').slice(0, 255),
      created_at: new Date().toISOString(),
    });
  }

  function getEmployeeSummary(membershipId) {
    if (!membershipId) return null;
    const emp = organizationsStore.getRawMembershipById(membershipId);
    if (!emp) return null;
    return {
      id: emp.id,
      organization: emp.organization,
      employee_id: emp.employee_id,
      full_name: emp.full_name,
      email: emp.email,
      job_title: emp.job_title,
      department: emp.department,
      role: emp.role,
      role_label: emp.role_label,
    };
  }

  function isTaskOverdue(task) {
    if (!task.due_date) return false;
    if (task.status === 'done' || task.status === 'cancelled') return false;
    return task.due_date < todayIso();
  }

  function getTagsForTask(taskId) {
    const ids = new Set(
      state.tagAssignments.filter((a) => a.task === taskId).map((a) => a.tag)
    );
    return state.tags.filter((t) => ids.has(t.id));
  }

  function syncTaskTags(task, tagNames) {
    if (!Array.isArray(tagNames)) return;
    state.tagAssignments = state.tagAssignments.filter((a) => a.task !== task.id);
    const seen = new Set();
    for (const raw of tagNames) {
      const name = String(raw || '').trim().slice(0, 40);
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      let tag = state.tags.find(
        (t) => t.organization === task.organization && t.name.toLowerCase() === key
      );
      if (!tag) {
        tag = {
          id: state.nextTagId++,
          organization: task.organization,
          name,
          color: colorForTag(name),
        };
        state.tags.push(tag);
      }
      state.tagAssignments.push({ task: task.id, tag: tag.id });
    }
  }

  function generateTaskKey(project) {
    const prefix = String(project.project_key || 'TASK').trim().toUpperCase();
    let maxNum = 0;
    for (const t of state.tasks) {
      if (t.organization !== project.organization) continue;
      if (t.task_key.startsWith(`${prefix}-`)) {
        const suffix = t.task_key.slice(prefix.length + 1);
        if (/^\d+$/.test(suffix)) {
          maxNum = Math.max(maxNum, Number(suffix));
        }
      }
    }
    return `${prefix}-${String(maxNum + 1).padStart(3, '0')}`;
  }

  function nextPosition(orgId, status) {
    const positions = state.tasks
      .filter((t) => t.organization === orgId && t.status === status)
      .map((t) => t.position ?? 0);
    return positions.length ? Math.max(...positions) + 1 : 0;
  }

  function enrichTask(task) {
    const project = projectsStore.getRawProjectById(task.project);
    const team = task.team ? teamsStore.getRawTeamById(task.team) : null;
    return {
      ...task,
      project_name: project?.name || '',
      project_key: project?.project_key || '',
      team_name: team?.name || '',
      assignee_details: getEmployeeSummary(task.assignee),
      created_by_details: getEmployeeSummary(task.created_by),
      status_label: TASK_STATUS_LABELS[task.status] || task.status,
      priority_label: TASK_PRIORITY_LABELS[task.priority] || task.priority,
      tags: getTagsForTask(task.id),
      comments_count: state.comments.filter((c) => c.task === task.id).length,
      attachments_count: state.attachments.filter((a) => a.task === task.id).length,
      is_overdue: isTaskOverdue(task),
    };
  }

  function findTaskOrThrow(taskId) {
    const idNum = Number(taskId);
    const match = state.tasks.find((t) => t.id === idNum);
    if (!match) throw new ApiError(404, 'Task not found.');
    return match;
  }

  function validateTaskPayload(payload, { partial = false, existing = null } = {}) {
    const errors = {};
    const result = {};

    const projectId =
      payload.project !== undefined ? Number(payload.project) : existing?.project;
    let project = null;
    if (!partial || payload.project !== undefined) {
      if (!projectId) {
        errors.project = 'Select a project.';
      } else {
        project = projectsStore.getRawProjectById(projectId);
        if (!project) errors.project = 'Selected project does not exist.';
        else result.project = project.id;
      }
    } else if (existing?.project) {
      project = projectsStore.getRawProjectById(existing.project);
    }

    const orgId =
      payload.organization !== undefined
        ? Number(payload.organization)
        : existing?.organization || project?.organization;

    if (!partial || payload.organization !== undefined) {
      if (!orgId) {
        errors.organization = 'Organization is required.';
      } else {
        try {
          organizationsStore.getOrganization(orgId);
          result.organization = orgId;
        } catch {
          errors.organization = 'Selected organization does not exist.';
        }
      }
    }

    if (project && orgId && project.organization !== orgId) {
      errors.project = 'Selected project does not belong to this organization.';
    }

    if (!partial || payload.title !== undefined) {
      const title = String(payload.title ?? '').trim();
      if (title.length < 2) errors.title = 'Task title must be at least 2 characters.';
      else result.title = title.slice(0, 200);
    }

    if (payload.description !== undefined) {
      result.description = String(payload.description ?? '').trim();
    }

    if (payload.team !== undefined) {
      if (payload.team === null || payload.team === '') {
        result.team = null;
      } else {
        const team = teamsStore.getRawTeamById(Number(payload.team));
        if (!team) errors.team = 'Selected team was not found.';
        else if (orgId && team.organization !== orgId) {
          errors.team = 'Selected team must belong to the same organization.';
        } else {
          result.team = team.id;
        }
      }
    }

    if (payload.assignee !== undefined) {
      if (payload.assignee === null || payload.assignee === '') {
        result.assignee = null;
      } else {
        const emp = organizationsStore.getRawMembershipById(Number(payload.assignee));
        if (!emp) errors.assignee = 'Selected assignee was not found.';
        else if (orgId && emp.organization !== orgId) {
          errors.assignee = 'Assignee must belong to the same organization.';
        } else {
          result.assignee = emp.id;
        }
      }
    }

    if (!partial || payload.priority !== undefined) {
      const priority = String(payload.priority ?? 'medium').trim();
      if (!TASK_PRIORITIES.includes(priority)) errors.priority = 'Select a valid priority.';
      else result.priority = priority;
    }

    if (!partial || payload.status !== undefined) {
      const status = String(payload.status ?? 'todo').trim();
      const allowedStatuses =
        typeof workflowProvider === 'function' && orgId
          ? workflowProvider(orgId).map((s) => s.slug)
          : TASK_STATUSES;
      if (!allowedStatuses.includes(status)) errors.status = 'Select a valid status.';
      else result.status = status;
    }

    if (payload.start_date !== undefined) {
      const sd = String(payload.start_date ?? '').trim();
      if (!sd) result.start_date = null;
      else if (!isValidIsoDate(sd)) errors.start_date = 'Enter a valid start date (YYYY-MM-DD).';
      else result.start_date = sd;
    }

    if (payload.due_date !== undefined) {
      const dd = String(payload.due_date ?? '').trim();
      if (!dd) result.due_date = null;
      else if (!isValidIsoDate(dd)) errors.due_date = 'Enter a valid due date (YYYY-MM-DD).';
      else result.due_date = dd;
    }

    const effStart = result.start_date !== undefined ? result.start_date : existing?.start_date;
    const effDue = result.due_date !== undefined ? result.due_date : existing?.due_date;
    if (effStart && effDue && effDue < effStart) {
      errors.due_date = 'Due date cannot be earlier than start date.';
    }

    for (const hourField of ['estimated_hours', 'actual_hours']) {
      if (payload[hourField] !== undefined) {
        if (payload[hourField] === null || String(payload[hourField]).trim() === '') {
          result[hourField] = null;
        } else {
          const parsed = Number(payload[hourField]);
          if (!Number.isFinite(parsed) || parsed < 0) {
            errors[hourField] = 'Hours must be a non-negative number.';
          } else {
            result[hourField] = Number(parsed.toFixed(2));
          }
        }
      }
    }

    if (payload.tag_names !== undefined) {
      if (!Array.isArray(payload.tag_names)) {
        errors.tag_names = 'Tags must be a list.';
      } else {
        result.tag_names = payload.tag_names;
      }
    }

    if (Object.keys(errors).length > 0) {
      throw new ApiError(400, 'Please fix the highlighted task fields.', errors);
    }

    return { data: result, project };
  }

  function applyFilters(tasks, params = {}) {
    const orgId = params.organization ? Number(params.organization) : null;
    const projectId = params.project && params.project !== 'all' ? Number(params.project) : null;
    const teamId = params.team && params.team !== 'all' ? Number(params.team) : null;
    const assigneeId = params.assignee && params.assignee !== 'all' ? Number(params.assignee) : null;
    const status = params.status && params.status !== 'all' ? String(params.status) : null;
    const priority = params.priority && params.priority !== 'all' ? String(params.priority) : null;
    const dueFilter = params.due_date ? String(params.due_date) : '';
    const q = String(params.search || '').trim().toLowerCase();
    const today = todayIso();
    const upcomingLimit = addDaysIso(14);

    return tasks.filter((t) => {
      if (orgId && t.organization !== orgId) return false;
      if (projectId && t.project !== projectId) return false;
      if (teamId && t.team !== teamId) return false;
      if (assigneeId && t.assignee !== assigneeId) return false;
      if (status && t.status !== status) return false;
      if (priority && t.priority !== priority) return false;

      if (dueFilter === 'today') {
        if (t.due_date !== today || t.status === 'done' || t.status === 'cancelled') return false;
      } else if (dueFilter === 'overdue') {
        if (!isTaskOverdue(t)) return false;
      } else if (dueFilter === 'upcoming') {
        if (!t.due_date || t.due_date < today || t.due_date > upcomingLimit || t.status === 'done' || t.status === 'cancelled') {
          return false;
        }
      } else if (isValidIsoDate(dueFilter)) {
        if (t.due_date !== dueFilter) return false;
      }

      if (!q) return true;
      const proj = projectsStore.getRawProjectById(t.project);
      const assignee = t.assignee ? organizationsStore.getRawMembershipById(t.assignee) : null;
      return (
        t.title.toLowerCase().includes(q) ||
        t.task_key.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        (proj?.name || '').toLowerCase().includes(q) ||
        (assignee?.full_name || '').toLowerCase().includes(q)
      );
    });
  }

  state = load();
  let workflowProvider = null;
  let transitionValidator = null;
  let automationHook = null;

  function resolveStatusLabel(orgId, slug) {
    if (typeof workflowProvider === 'function' && orgId) {
      const match = workflowProvider(orgId).find((s) => s.slug === slug);
      if (match) return match.label;
    }
    return TASK_STATUS_LABELS[slug] || slug;
  }

  // Wire live Task Progress back into Phase 6 Projects
  if (typeof projectsStore.setTaskProgressProvider === 'function') {
    projectsStore.setTaskProgressProvider((projectId) => {
      const active = state.tasks.filter(
        (t) => t.project === Number(projectId) && t.status !== 'cancelled'
      );
      const total = active.length;
      const completed = active.filter((t) => t.status === 'done').length;
      const overdue = active.filter(isTaskOverdue).length;
      const pct = total > 0 ? Math.round((completed / total) * 100) : null;
      const progressStatus =
        pct === 100 ? 'completed' : pct !== null ? 'in_progress' : 'not_started';
      return {
        total_tasks: total,
        completed_tasks: completed,
        pending_tasks: total - completed,
        overdue_tasks: overdue,
        progress_percent: pct,
        progress_status: progressStatus,
      };
    });
  }

  // Wire live Task Workload back into Phase 5 Teams
  if (typeof teamsStore.setTaskWorkloadProvider === 'function') {
    teamsStore.setTaskWorkloadProvider((teamId) => {
      const teamTasks = state.tasks.filter(
        (t) => t.team === Number(teamId) && t.status !== 'cancelled'
      );
      const byMember = new Map();
      for (const t of teamTasks) {
        if (!t.assignee) continue;
        const entry = byMember.get(t.assignee) || {
          assigned_tasks: 0,
          completed_tasks: 0,
          pending_tasks: 0,
          overdue_tasks: 0,
        };
        entry.assigned_tasks += 1;
        if (t.status === 'done') entry.completed_tasks += 1;
        else entry.pending_tasks += 1;
        if (isTaskOverdue(t)) entry.overdue_tasks += 1;
        byMember.set(t.assignee, entry);
      }
      return byMember;
    });
  }

  function resolveRoleTier(role) {
    const r = String(role || '').trim().toLowerCase();
    if (r === 'super_admin' || r === 'organization_owner' || r === 'organization_admin') {
      return 'admin';
    }
    if (r === 'manager' || r === 'project_manager' || r === 'team_leader') {
      return 'manager';
    }
    return 'employee';
  }

  function resolveActorScope(orgId, actorId = null, role = 'organization_admin') {
    const targetOrg = orgId ? Number(orgId) : null;
    const actorNum = actorId ? Number(actorId) : null;
    const roleTier = resolveRoleTier(role);

    if (roleTier === 'admin') {
      return {
        roleTier,
        actorId: actorNum,
        organizationId: targetOrg,
        authorizedTeamIds: null,
        authorizedProjectIds: null,
        canCreate: true,
        canFilterTeam: true,
        canFilterAssignee: true,
        canFilterProject: true,
      };
    }

    const orgTeams = targetOrg && typeof teamsStore.getRawTeamsByOrganization === 'function'
      ? teamsStore.getRawTeamsByOrganization(targetOrg)
      : [];
    const orgProjects = targetOrg && typeof projectsStore.getRawProjectsByOrganization === 'function'
      ? projectsStore.getRawProjectsByOrganization(targetOrg)
      : [];

    const teamIds = new Set();
    const projectIds = new Set();

    if (actorNum) {
      for (const team of orgTeams) {
        const leaderId = team.leader ?? team.team_leader;
        if (Number(leaderId) === actorNum) {
          teamIds.add(Number(team.id));
          continue;
        }
        if (typeof teamsStore.listMembers === 'function') {
          const memRes = teamsStore.listMembers(team.id);
          const members = Array.isArray(memRes) ? memRes : memRes?.results || [];
          if (members.some((m) => Number(m.organization_membership) === actorNum)) {
            teamIds.add(Number(team.id));
          }
        }
      }

      for (const project of orgProjects) {
        const managerId = project.manager ?? project.project_manager;
        if (Number(managerId) === actorNum) {
          projectIds.add(Number(project.id));
          continue;
        }
        if (roleTier === 'manager' && project.team && teamIds.has(Number(project.team))) {
          projectIds.add(Number(project.id));
          continue;
        }
        if (typeof projectsStore.listMembers === 'function') {
          const memRes = projectsStore.listMembers(project.id);
          const members = Array.isArray(memRes) ? memRes : memRes?.results || [];
          if (members.some((m) => Number(m.organization_membership) === actorNum)) {
            projectIds.add(Number(project.id));
          }
        }
      }
    }

    return {
      roleTier,
      actorId: actorNum,
      organizationId: targetOrg,
      authorizedTeamIds: teamIds,
      authorizedProjectIds: projectIds,
      canCreate: roleTier === 'manager',
      canFilterTeam: roleTier === 'manager',
      canFilterAssignee: roleTier === 'manager',
      canFilterProject: true,
    };
  }

  function canActorAccessTask(task, scope) {
    if (!task || !scope) return false;
    if (scope.organizationId && Number(task.organization) !== Number(scope.organizationId)) {
      return false;
    }
    if (scope.roleTier === 'admin') return true;
    const actorNum = scope.actorId ? Number(scope.actorId) : null;
    if (actorNum && (Number(task.assignee) === actorNum || Number(task.created_by) === actorNum)) {
      return true;
    }
    if (scope.roleTier === 'manager') {
      if (task.team && scope.authorizedTeamIds?.has(Number(task.team))) return true;
      if (task.project && scope.authorizedProjectIds?.has(Number(task.project))) return true;
      return false;
    }
    // Employee: personal (assigned/created) tasks + assigned project deadlines
    if (task.project && scope.authorizedProjectIds?.has(Number(task.project))) return true;
    return false;
  }

  function canActorEditTask(task, scope) {
    if (!canActorAccessTask(task, scope)) return false;
    if (scope.roleTier === 'admin') return true;
    if (scope.roleTier === 'manager') {
      const actorNum = scope.actorId ? Number(scope.actorId) : null;
      return (
        (actorNum && (Number(task.assignee) === actorNum || Number(task.created_by) === actorNum)) ||
        Boolean(task.team && scope.authorizedTeamIds?.has(Number(task.team))) ||
        Boolean(task.project && scope.authorizedProjectIds?.has(Number(task.project)))
      );
    }
    return false;
  }

  function canActorUpdateStatus(task, scope) {
    if (!canActorAccessTask(task, scope)) return false;
    if (scope.roleTier === 'admin' || scope.roleTier === 'manager') return true;
    const actorNum = scope.actorId ? Number(scope.actorId) : null;
    return Boolean(
      actorNum && (Number(task.assignee) === actorNum || Number(task.created_by) === actorNum)
    );
  }

  function serializeScopeMeta(scope) {
    return {
      role_tier: scope.roleTier,
      authorized_team_ids: scope.authorizedTeamIds ? Array.from(scope.authorizedTeamIds) : null,
      authorized_project_ids: scope.authorizedProjectIds
        ? Array.from(scope.authorizedProjectIds)
        : null,
      can_create: scope.canCreate,
      can_filter_team: scope.canFilterTeam,
      can_filter_assignee: scope.canFilterAssignee,
      can_filter_project: scope.canFilterProject,
    };
  }

  return {
    resolveActorScope,
    canActorAccessTask,
    canActorEditTask,
    canActorUpdateStatus,

    getStatistics({ organization = null, assignee = null } = {}) {
      const orgTasks = applyFilters(state.tasks, { organization });
      const today = todayIso();
      const soon = addDaysIso(21);
      const actorNum = assignee ? Number(assignee) : 1;

      const upcoming = orgTasks
        .filter(
          (t) =>
            t.due_date &&
            t.due_date >= today &&
            t.due_date <= soon &&
            t.status !== 'done' &&
            t.status !== 'cancelled'
        )
        .sort((a, b) => a.due_date.localeCompare(b.due_date))
        .slice(0, 6)
        .map(enrichTask);

      const recentlyUpdated = [...orgTasks]
        .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
        .slice(0, 6)
        .map(enrichTask);

      return {
        total_tasks: orgTasks.length,
        my_tasks: orgTasks.filter((t) => t.assignee === actorNum).length,
        backlog_tasks: orgTasks.filter((t) => t.status === 'backlog').length,
        todo_tasks: orgTasks.filter((t) => t.status === 'todo').length,
        in_progress_tasks: orgTasks.filter((t) => t.status === 'in_progress').length,
        in_review_tasks: orgTasks.filter((t) => t.status === 'in_review').length,
        completed_tasks: orgTasks.filter((t) => t.status === 'done').length,
        cancelled_tasks: orgTasks.filter((t) => t.status === 'cancelled').length,
        overdue_tasks: orgTasks.filter(isTaskOverdue).length,
        status_distribution: TASK_STATUSES.map((status) => ({
          status,
          label: TASK_STATUS_LABELS[status],
          count: orgTasks.filter((t) => t.status === status).length,
        })),
        priority_distribution: TASK_PRIORITIES.map((priority) => ({
          priority,
          label: TASK_PRIORITY_LABELS[priority],
          count: orgTasks.filter((t) => t.priority === priority).length,
        })),
        upcoming_deadlines: upcoming,
        recently_updated: recentlyUpdated,
      };
    },

    listTasks(params = {}, { actorId = null, role = 'organization_admin' } = {}) {
      const scope = resolveActorScope(params.organization, actorId, role);
      const scoped =
        scope.roleTier === 'admin'
          ? state.tasks
          : state.tasks.filter((t) => canActorAccessTask(t, scope));
      const filtered = applyFilters(scoped, params);
      const sortRaw = String(params.sort || '-updated_at');
      const desc = sortRaw.startsWith('-');
      const field = desc ? sortRaw.slice(1) : sortRaw;

      filtered.sort((a, b) => {
        let cmp = 0;
        if (field === 'priority') {
          cmp = (PRIORITY_RANK[a.priority] || 0) - (PRIORITY_RANK[b.priority] || 0);
        } else if (field === 'due_date') {
          cmp = (a.due_date || '9999-12-31').localeCompare(b.due_date || '9999-12-31');
        } else {
          cmp = String(a[field] || '').localeCompare(String(b[field] || ''));
        }
        return desc ? -cmp : cmp;
      });

      const pageSize = Math.min(Math.max(Number(params.pageSize) || 10, 1), 50);
      const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
      const page = Math.min(Math.max(Number(params.page) || 1, 1), totalPages);
      const start = (page - 1) * pageSize;

      return {
        count: filtered.length,
        page,
        page_size: pageSize,
        total_pages: totalPages,
        results: filtered.slice(start, start + pageSize).map(enrichTask),
      };
    },

    getCalendarTasks(params = {}, { actorId = null, role = 'organization_admin' } = {}) {
      const orgId = params.organization ? Number(params.organization) : 1;
      const scope = resolveActorScope(orgId, actorId, role);
      const today = todayIso();
      const soon = addDaysIso(14);

      const accessibleTasks = state.tasks.filter((t) => canActorAccessTask(t, scope));

      const filtered = applyFilters(accessibleTasks, {
        ...params,
        organization: orgId,
      }).filter((t) => {
        if (!params.start && !params.end) return true;
        if (!t.due_date) return false;
        if (params.start && isValidIsoDate(params.start) && t.due_date < params.start) return false;
        if (params.end && isValidIsoDate(params.end) && t.due_date > params.end) return false;
        return true;
      });

      filtered.sort((a, b) => {
        const dateCmp = (a.due_date || '9999-12-31').localeCompare(b.due_date || '9999-12-31');
        if (dateCmp !== 0) return dateCmp;
        const prioCmp = (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0);
        if (prioCmp !== 0) return prioCmp;
        return a.id - b.id;
      });

      // Build scoped filter options from accessible tasks + authorized teams/projects
      const orgTeams =
        typeof teamsStore.getRawTeamsByOrganization === 'function'
          ? teamsStore.getRawTeamsByOrganization(orgId)
          : [];
      const orgProjects =
        typeof projectsStore.getRawProjectsByOrganization === 'function'
          ? projectsStore.getRawProjectsByOrganization(orgId)
          : [];
      const allowedTeams = orgTeams
        .filter((team) => scope.roleTier === 'admin' || scope.authorizedTeamIds?.has(Number(team.id)))
        .map((team) => ({ id: team.id, name: team.name }));
      const allowedProjects = orgProjects
        .filter(
          (project) =>
            scope.roleTier === 'admin' || scope.authorizedProjectIds?.has(Number(project.id))
        )
        .map((project) => ({ id: project.id, name: project.name, project_key: project.project_key }));

      const assigneeMap = new Map();
      if (scope.roleTier !== 'employee') {
        for (const t of accessibleTasks) {
          if (t.assignee && !assigneeMap.has(t.assignee)) {
            const emp = organizationsStore.getRawMembershipById(t.assignee);
            if (emp) {
              assigneeMap.set(emp.id, {
                id: emp.id,
                full_name: emp.full_name,
                employee_id: emp.employee_id,
              });
            }
          }
        }
      } else if (scope.actorId) {
        const self = organizationsStore.getRawMembershipById(scope.actorId);
        if (self) {
          assigneeMap.set(self.id, {
            id: self.id,
            full_name: self.full_name,
            employee_id: self.employee_id,
          });
        }
      }

      const results = filtered.map((task) => ({
        ...enrichTask(task),
        can_edit: canActorEditTask(task, scope),
        can_reschedule: canActorEditTask(task, scope),
        can_update_status: canActorUpdateStatus(task, scope),
      }));

      const summary = {
        total: accessibleTasks.length,
        scheduled: accessibleTasks.filter((t) => Boolean(t.due_date)).length,
        unscheduled: accessibleTasks.filter((t) => !t.due_date).length,
        overdue: accessibleTasks.filter(isTaskOverdue).length,
        upcoming: accessibleTasks.filter(
          (t) =>
            t.due_date &&
            t.due_date >= today &&
            t.due_date <= soon &&
            t.status !== 'done' &&
            t.status !== 'cancelled'
        ).length,
        completed: accessibleTasks.filter((t) => t.status === 'done').length,
      };

      return {
        count: results.length,
        results,
        summary,
        scope: serializeScopeMeta(scope),
        filter_options: {
          teams: allowedTeams,
          projects: allowedProjects,
          assignees: Array.from(assigneeMap.values()).sort((a, b) =>
            a.full_name.localeCompare(b.full_name)
          ),
        },
      };
    },

    getMyTasks({ organization = null, assignee = 1, tab = 'all' } = {}) {
      const actorNum = Number(assignee) || 1;
      const today = todayIso();
      let mine = applyFilters(state.tasks, { organization, assignee: actorNum });

      if (tab === 'today') {
        mine = mine.filter(
          (t) => t.due_date === today && t.status !== 'done' && t.status !== 'cancelled'
        );
      } else if (tab === 'upcoming') {
        mine = mine.filter(
          (t) => t.due_date && t.due_date > today && t.status !== 'done' && t.status !== 'cancelled'
        );
      } else if (tab === 'overdue') {
        mine = mine.filter(isTaskOverdue);
      } else if (tab === 'completed') {
        mine = mine.filter((t) => t.status === 'done');
      }

      mine.sort((a, b) =>
        (a.due_date || '9999-12-31').localeCompare(b.due_date || '9999-12-31')
      );

      return {
        count: mine.length,
        results: mine.map(enrichTask),
      };
    },

    getKanbanBoard(params = {}) {
      const filtered = applyFilters(state.tasks, params);
      const orgId = params.organization ? Number(params.organization) : 1;
      const statusDefs =
        typeof workflowProvider === 'function'
          ? workflowProvider(orgId)
          : TASK_STATUSES.map((status, idx) => ({
              slug: status,
              label: TASK_STATUS_LABELS[status],
              color: null,
              category: status,
              position: idx,
              is_terminal: status === 'done' || status === 'cancelled',
            }));

      const columns = statusDefs
        .slice()
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
        .map((def) => {
          const items = filtered
            .filter((t) => t.status === def.slug)
            .sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id - b.id)
            .map((t) => ({ ...enrichTask(t), status_label: def.label }));
          return {
            status: def.slug,
            label: def.label,
            color: def.color || null,
            category: def.category || def.slug,
            is_terminal: Boolean(def.is_terminal),
            count: items.length,
            tasks: items,
          };
        });
      return { total_tasks: filtered.length, columns };
    },

    getTask(taskId) {
      return enrichTask(findTaskOrThrow(taskId));
    },

    createTask(payload, actorId = null) {
      const { data, project } = validateTaskPayload(payload, { partial: false });
      const now = new Date().toISOString();
      const status = data.status || 'todo';
      const orgId = data.organization || project.organization;
      const task = {
        id: state.nextTaskId++,
        organization: orgId,
        project: project.id,
        team: data.team !== undefined ? data.team : project.team || null,
        title: data.title,
        task_key: generateTaskKey(project),
        description: data.description || '',
        assignee: data.assignee ?? null,
        created_by: actorId ? Number(actorId) : null,
        priority: data.priority || 'medium',
        status,
        position: nextPosition(orgId, status),
        start_date: data.start_date ?? null,
        due_date: data.due_date ?? null,
        estimated_hours: data.estimated_hours ?? null,
        actual_hours: data.actual_hours ?? 0,
        created_at: now,
        updated_at: now,
      };
      state.tasks.unshift(task);
      if (data.tag_names) {
        syncTaskTags(task, data.tag_names);
      }
      recordActivity(task.id, 'task_created', `Created task ${task.task_key}: ${task.title}`, actorId);
      if (task.assignee) {
        const emp = organizationsStore.getRawMembershipById(task.assignee);
        if (emp) {
          recordActivity(task.id, 'task_assigned', `Assigned to ${emp.full_name}.`, actorId);
        }
      }
      save();
      if (typeof automationHook === 'function' && task.assignee) {
        automationHook(task, 'task_assigned', { actorId, eventKey: `create:${task.id}:${task.assignee}` });
      }
      return { ...enrichTask(task), status_label: resolveStatusLabel(task.organization, task.status) };
    },

    updateTask(taskId, payload, { partial = true, actorId = null } = {}) {
      const existing = findTaskOrThrow(taskId);
      const { data } = validateTaskPayload(payload, { partial, existing });
      const prev = {
        status: existing.status,
        priority: existing.priority,
        assignee: existing.assignee,
        due_date: existing.due_date,
        description: existing.description,
      };

      const { tag_names, ...fields } = data;
      Object.assign(existing, fields, { updated_at: new Date().toISOString() });
      if (tag_names !== undefined) {
        syncTaskTags(existing, tag_names);
      }

      if (existing.status !== prev.status) {
        recordActivity(
          existing.id,
          'status_changed',
          `Changed status from ${resolveStatusLabel(existing.organization, prev.status)} to ${resolveStatusLabel(existing.organization, existing.status)}.`,
          actorId
        );
      }
      if (existing.priority !== prev.priority) {
        recordActivity(
          existing.id,
          'priority_changed',
          `Changed priority to ${TASK_PRIORITY_LABELS[existing.priority]}.`,
          actorId
        );
      }
      if (existing.assignee !== prev.assignee) {
        const emp = existing.assignee
          ? organizationsStore.getRawMembershipById(existing.assignee)
          : null;
        recordActivity(
          existing.id,
          'task_assigned',
          emp ? `Reassigned to ${emp.full_name}.` : 'Cleared assignee.',
          actorId
        );
      }
      if (existing.due_date !== prev.due_date) {
        recordActivity(
          existing.id,
          'due_date_updated',
          `Updated due date to ${existing.due_date || 'none'}.`,
          actorId
        );
      }
      if (existing.description !== prev.description) {
        recordActivity(existing.id, 'description_updated', 'Updated task description.', actorId);
      }

      save();
      if (typeof automationHook === 'function') {
        if (existing.status !== prev.status) {
          automationHook(existing, 'status_changed', {
            actorId,
            eventKey: `status:${existing.id}:${prev.status}->${existing.status}:${existing.updated_at}`,
          });
        }
        if (existing.assignee !== prev.assignee && existing.assignee) {
          automationHook(existing, 'task_assigned', {
            actorId,
            eventKey: `assign:${existing.id}:${existing.assignee}:${existing.updated_at}`,
          });
        }
        if (existing.priority !== prev.priority) {
          automationHook(existing, 'priority_changed', {
            actorId,
            eventKey: `prio:${existing.id}:${existing.priority}:${existing.updated_at}`,
          });
        }
      }
      return { ...enrichTask(existing), status_label: resolveStatusLabel(existing.organization, existing.status) };
    },

    updateTaskStatus(taskId, { status, position } = {}, actorId = null) {
      const existing = findTaskOrThrow(taskId);
      const allowedStatuses =
        typeof workflowProvider === 'function'
          ? workflowProvider(existing.organization).map((s) => s.slug)
          : TASK_STATUSES;
      if (!allowedStatuses.includes(status)) {
        throw new ApiError(400, 'Select a valid task status.', { status: 'Invalid status.' });
      }
      if (existing.status !== status && typeof transitionValidator === 'function') {
        transitionValidator(existing.organization, existing.status, status);
      }
      const prevStatus = existing.status;
      existing.status = status;

      // Re-index column smoothly so within-column ordering persists deterministically
      const siblings = state.tasks
        .filter((t) => t.organization === existing.organization && t.status === status && t.id !== existing.id)
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id - b.id);

      const targetIndex =
        typeof position === 'number' && Number.isFinite(position)
          ? Math.max(0, Math.min(Math.floor(position), siblings.length))
          : siblings.length;

      siblings.splice(targetIndex, 0, existing);
      siblings.forEach((item, idx) => {
        item.position = idx;
      });
      existing.updated_at = new Date().toISOString();

      if (prevStatus !== status) {
        recordActivity(
          existing.id,
          'status_changed',
          `Moved from ${resolveStatusLabel(existing.organization, prevStatus)} to ${resolveStatusLabel(existing.organization, status)}.`,
          actorId
        );
      }

      save();
      if (prevStatus !== status && typeof automationHook === 'function') {
        automationHook(existing, 'status_changed', {
          actorId,
          eventKey: `status:${existing.id}:${prevStatus}->${status}:${existing.updated_at}`,
        });
      }
      return { ...enrichTask(existing), status_label: resolveStatusLabel(existing.organization, status) };
    },

    deleteTask(taskId) {
      const existing = findTaskOrThrow(taskId);
      const taskAttachments = state.attachments.filter((a) => a.task === existing.id);
      for (const att of taskAttachments) {
        if (persist && att.storage_name) {
          const abs = path.join(uploadsDir, att.storage_name);
          if (fs.existsSync(abs)) fs.unlinkSync(abs);
        }
      }
      state.tasks = state.tasks.filter((t) => t.id !== existing.id);
      state.tagAssignments = state.tagAssignments.filter((a) => a.task !== existing.id);
      state.comments = state.comments.filter((c) => c.task !== existing.id);
      state.attachments = state.attachments.filter((a) => a.task !== existing.id);
      state.activities = state.activities.filter((a) => a.task !== existing.id);
      save();
    },

    listActivities(taskId) {
      const task = findTaskOrThrow(taskId);
      const rows = state.activities
        .filter((a) => a.task === task.id)
        .map((a) => ({ ...a, actor_details: getEmployeeSummary(a.actor) }));
      return { count: rows.length, results: rows };
    },

    listComments(taskId) {
      const task = findTaskOrThrow(taskId);
      const rows = state.comments
        .filter((c) => c.task === task.id)
        .map((c) => ({ ...c, author_details: getEmployeeSummary(c.author) }));
      return { count: rows.length, results: rows };
    },

    addComment(taskId, { content, author = null } = {}) {
      const task = findTaskOrThrow(taskId);
      const cleaned = String(content ?? '').trim();
      if (!cleaned) {
        throw new ApiError(400, 'Comment content cannot be empty.', {
          content: 'Enter a comment.',
        });
      }
      const now = new Date().toISOString();
      const row = {
        id: state.nextCommentId++,
        task: task.id,
        author: author ? Number(author) : null,
        content: cleaned,
        created_at: now,
        updated_at: now,
      };
      state.comments.push(row);
      recordActivity(task.id, 'comment_added', 'Added a comment.', row.author);
      save();
      return { ...row, author_details: getEmployeeSummary(row.author) };
    },

    updateComment(taskId, commentId, { content } = {}, { actorId = null, role = 'organization_admin' } = {}) {
      const task = findTaskOrThrow(taskId);
      const row = state.comments.find((c) => c.task === task.id && c.id === Number(commentId));
      if (!row) throw new ApiError(404, 'Comment not found.');
      if (role !== 'organization_admin' && (!actorId || Number(row.author) !== Number(actorId))) {
        throw new ApiError(403, 'You can only edit your own comments.');
      }
      const cleaned = String(content ?? '').trim();
      if (!cleaned) {
        throw new ApiError(400, 'Comment content cannot be empty.', {
          content: 'Enter a comment.',
        });
      }
      row.content = cleaned;
      row.updated_at = new Date().toISOString();
      save();
      return { ...row, author_details: getEmployeeSummary(row.author) };
    },

    deleteComment(taskId, commentId, { actorId = null, role = 'organization_admin' } = {}) {
      const task = findTaskOrThrow(taskId);
      const row = state.comments.find((c) => c.task === task.id && c.id === Number(commentId));
      if (!row) throw new ApiError(404, 'Comment not found.');
      if (role !== 'organization_admin' && (!actorId || Number(row.author) !== Number(actorId))) {
        throw new ApiError(403, 'You can only delete your own comments.');
      }
      state.comments = state.comments.filter((c) => c.id !== row.id);
      save();
    },

    listAttachments(taskId) {
      const task = findTaskOrThrow(taskId);
      const rows = state.attachments
        .filter((a) => a.task === task.id)
        .map(({ storage_name: _hidden, ...rest }) => ({
          ...rest,
          uploaded_by_details: getEmployeeSummary(rest.uploaded_by),
          download_url: `/api/tasks/${task.id}/attachments/${rest.id}/download/`,
        }));
      return { count: rows.length, results: rows };
    },

    addAttachment(taskId, { filename, content_base64, mime_type = 'application/octet-stream' } = {}, actorId = null) {
      const task = findTaskOrThrow(taskId);
      const safeName = path.basename(String(filename || '').trim());
      if (!safeName) {
        throw new ApiError(400, 'Attachment filename is required.', { file: 'Select a valid file.' });
      }
      const ext = path.extname(safeName).toLowerCase();
      if (!ALLOWED_ATTACHMENT_EXTENSIONS.has(ext)) {
        throw new ApiError(
          400,
          `File type '${ext || 'unknown'}' is not allowed.`,
          { file: 'Unsupported file type.' }
        );
      }
      if (!content_base64 || typeof content_base64 !== 'string') {
        throw new ApiError(400, 'File payload is missing.', { file: 'Select a valid file.' });
      }
      const cleanBase64 = content_base64.includes(',') ? content_base64.split(',')[1] : content_base64;
      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length === 0) {
        throw new ApiError(400, 'Uploaded file is empty.', { file: 'File cannot be empty.' });
      }
      if (buffer.length > MAX_ATTACHMENT_BYTES) {
        throw new ApiError(400, 'File exceeds the 5 MB maximum upload limit.', {
          file: 'Max file size is 5 MB.',
        });
      }

      const storageName = `${crypto.randomUUID()}${ext}`;
      if (persist) {
        fs.mkdirSync(uploadsDir, { recursive: true });
        fs.writeFileSync(path.join(uploadsDir, storageName), buffer);
      }

      const row = {
        id: state.nextAttachmentId++,
        task: task.id,
        uploaded_by: actorId ? Number(actorId) : null,
        original_filename: safeName.slice(0, 255),
        storage_name: storageName,
        mime_type: String(mime_type || 'application/octet-stream').slice(0, 100),
        file_size: buffer.length,
        uploaded_at: new Date().toISOString(),
      };
      state.attachments.unshift(row);
      recordActivity(task.id, 'attachment_uploaded', `Uploaded attachment '${row.original_filename}'.`, actorId);
      save();

      const { storage_name: _hidden, ...publicRow } = row;
      return {
        ...publicRow,
        uploaded_by_details: getEmployeeSummary(row.uploaded_by),
        download_url: `/api/tasks/${task.id}/attachments/${row.id}/download/`,
      };
    },

    getAttachmentForDownload(taskId, attachmentId) {
      const task = findTaskOrThrow(taskId);
      const row = state.attachments.find((a) => a.task === task.id && a.id === Number(attachmentId));
      if (!row) throw new ApiError(404, 'Attachment not found.');
      const absPath = path.join(uploadsDir, row.storage_name);
      if (!persist || !fs.existsSync(absPath)) {
        throw new ApiError(404, 'Attachment file is missing from storage.');
      }
      return { row, absPath };
    },

    deleteAttachment(taskId, attachmentId, { actorId = null, role = 'organization_admin' } = {}) {
      const task = findTaskOrThrow(taskId);
      const row = state.attachments.find((a) => a.task === task.id && a.id === Number(attachmentId));
      if (!row) throw new ApiError(404, 'Attachment not found.');
      if (role !== 'organization_admin' && (!actorId || Number(row.uploaded_by) !== Number(actorId))) {
        throw new ApiError(403, 'You can only delete attachments you uploaded.');
      }
      if (persist && row.storage_name) {
        const absPath = path.join(uploadsDir, row.storage_name);
        if (fs.existsSync(absPath)) fs.unlinkSync(absPath);
      }
      state.attachments = state.attachments.filter((a) => a.id !== row.id);
      save();
    },

    listTags(orgId) {
      const rows = orgId
        ? state.tags.filter((t) => t.organization === Number(orgId))
        : state.tags;
      return { count: rows.length, results: rows };
    },

    listAttachmentsByOrganization(orgId) {
      const targetOrg = Number(orgId);
      const taskMap = new Map(
        state.tasks.filter((t) => t.organization === targetOrg).map((t) => [t.id, t])
      );
      return state.attachments
        .filter((a) => taskMap.has(a.task))
        .map((a) => {
          const t = taskMap.get(a.task);
          const uploader = a.uploaded_by ? organizationsStore.getRawMembershipById(a.uploaded_by) : null;
          return {
            id: a.id,
            source: 'task',
            original_filename: a.original_filename,
            mime_type: a.mime_type || 'application/octet-stream',
            file_size: a.file_size || 0,
            uploaded_by: a.uploaded_by,
            uploaded_by_name: uploader?.full_name || 'Member',
            uploaded_at: a.uploaded_at,
            task_id: t.id,
            task_key: t.task_key,
            project_id: t.project,
            download_url: `/api/tasks/${t.id}/attachments/${a.id}/download/`,
          };
        });
    },

    setWorkflowProvider(fn) {
      workflowProvider = fn;
    },

    setTransitionValidator(fn) {
      transitionValidator = fn;
    },

    setAutomationHook(fn) {
      automationHook = fn;
    },

    recordTaskActivity(taskId, action, description, actorId = null) {
      recordActivity(taskId, action, description, actorId);
      save();
    },

    countTasksByStatus(orgId, statusSlug) {
      return state.tasks.filter(
        (t) => t.organization === Number(orgId) && t.status === statusSlug
      ).length;
    },

    migrateTasksStatus(orgId, fromSlug, toSlug) {
      let moved = 0;
      for (const task of state.tasks) {
        if (task.organization === Number(orgId) && task.status === fromSlug) {
          task.status = toSlug;
          task.updated_at = new Date().toISOString();
          moved += 1;
        }
      }
      if (moved > 0) save();
      return moved;
    },

    getRawTaskById(taskId) {
      return state.tasks.find((t) => t.id === Number(taskId)) || null;
    },

    getRawTasksByOrganization(orgId) {
      return state.tasks.filter((t) => t.organization === Number(orgId));
    },
  };
}
