import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ApiError } from './organizationsStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_PROJECTS_FILE = path.resolve(__dirname, '..', 'data', 'projects.store.json');

export const PROJECT_STATUSES = [
  'planning',
  'active',
  'on_hold',
  'completed',
  'cancelled',
];

export const PROJECT_STATUS_LABELS = {
  planning: 'Planning',
  active: 'Active',
  on_hold: 'On Hold',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const PROJECT_PRIORITIES = ['low', 'medium', 'high', 'critical'];

export const PROJECT_PRIORITY_LABELS = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
};

export const PROJECT_MEMBER_ROLES = [
  'project_manager',
  'lead',
  'contributor',
  'viewer',
];

export const PROJECT_MEMBER_ROLE_LABELS = {
  project_manager: 'Project Manager',
  lead: 'Lead',
  contributor: 'Contributor',
  viewer: 'Viewer',
};

export const MILESTONE_STATUSES = [
  'not_started',
  'in_progress',
  'completed',
  'delayed',
];

export const MILESTONE_STATUS_LABELS = {
  not_started: 'Not Started',
  in_progress: 'In Progress',
  completed: 'Completed',
  delayed: 'Delayed',
};

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function isValidIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ''))) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validateSafeLogo(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return trimmed;
    }
  } catch {
    // Fall through
  }
  return null;
}

function normalizeProjectKey(value) {
  return String(value || '').trim().toUpperCase();
}

function isValidProjectKey(key) {
  return /^[A-Z0-9][A-Z0-9_-]{1,19}$/.test(key);
}

function buildSeedState(organizationsStore, teamsStore) {
  const orgsData = organizationsStore.listOrganizations();
  const primaryOrg =
    orgsData.results.find((o) => o.id === 1) ||
    orgsData.results[orgsData.results.length - 1];

  if (!primaryOrg) {
    return {
      nextProjectId: 1,
      nextMembershipId: 1,
      nextMilestoneId: 1,
      nextActivityId: 1,
      projects: [],
      memberships: [],
      milestones: [],
      activities: [],
    };
  }

  const orgMembers = organizationsStore.getRawMembersByOrganization(primaryOrg.id);
  const byCode = (code) => orgMembers.find((m) => m.employee_id === code)?.id || null;
  const orgTeams = teamsStore.getRawTeamsByOrganization(primaryOrg.id);
  const teamById = (id) => orgTeams.find((t) => t.id === id)?.id || orgTeams[0]?.id || null;

  const projects = [
    {
      id: 1,
      organization: primaryOrg.id,
      team: teamById(1),
      manager: byCode('TF-1007'),
      name: 'Core API Gateway Migration',
      project_key: 'TEAM-001',
      description:
        'Consolidate REST endpoints behind a unified gateway with structured rate limiting, observability hooks, and schema validation.',
      logo: '',
      start_date: '2026-10-01',
      end_date: '2027-01-15',
      priority: 'critical',
      status: 'active',
      budget: '125000.00',
      archived: false,
      created_at: '2026-09-20T09:00:00.000Z',
      updated_at: '2026-12-21T14:30:00.000Z',
    },
    {
      id: 2,
      organization: primaryOrg.id,
      team: teamById(2),
      manager: byCode('TF-1004'),
      name: 'Design System v2 Rollout',
      project_key: 'TEAM-002',
      description:
        'Standardize typography, spacing tokens, data tables, and accessible form controls across every TeamFlow module.',
      logo: '',
      start_date: '2026-11-01',
      end_date: '2027-02-28',
      priority: 'high',
      status: 'active',
      budget: '68000.00',
      archived: false,
      created_at: '2026-10-18T11:15:00.000Z',
      updated_at: '2026-12-19T16:40:00.000Z',
    },
    {
      id: 3,
      organization: primaryOrg.id,
      team: teamById(4),
      manager: byCode('TF-1007'),
      name: 'Enterprise Reporting Suite',
      project_key: 'TEAM-003',
      description:
        'Scope KPI exports, executive summaries, and delivery velocity dashboards aligned with quarterly OKR reviews.',
      logo: '',
      start_date: '2027-01-05',
      end_date: '2027-04-30',
      priority: 'medium',
      status: 'planning',
      budget: '54000.00',
      archived: false,
      created_at: '2026-12-01T08:45:00.000Z',
      updated_at: '2026-12-18T10:15:00.000Z',
    },
    {
      id: 4,
      organization: primaryOrg.id,
      team: teamById(5),
      manager: byCode('TF-1005'),
      name: 'Automated Regression Pipeline',
      project_key: 'TEAM-004',
      description:
        'Cross-browser smoke checks and API contract tests integrated into nightly CI runs to harden production releases.',
      logo: '',
      start_date: '2026-08-15',
      end_date: '2026-12-01',
      priority: 'high',
      status: 'on_hold',
      budget: '42000.00',
      archived: false,
      created_at: '2026-08-01T09:30:00.000Z',
      updated_at: '2026-12-12T12:00:00.000Z',
    },
    {
      id: 5,
      organization: primaryOrg.id,
      team: teamById(3),
      manager: byCode('TF-1004'),
      name: 'Workspace Onboarding Refresh',
      project_key: 'TEAM-005',
      description:
        'Streamlined navigation shell, organization profile setup, and team directory workflows delivered ahead of schedule.',
      logo: '',
      start_date: '2026-07-01',
      end_date: '2026-10-30',
      priority: 'low',
      status: 'completed',
      budget: '31500.00',
      archived: false,
      created_at: '2026-06-20T10:00:00.000Z',
      updated_at: '2026-10-29T17:00:00.000Z',
    },
  ];

  const seedMembers = [
    { project: 1, code: 'TF-1007', role: 'project_manager', joined_at: '2026-09-20' },
    { project: 1, code: 'TF-1003', role: 'lead', joined_at: '2026-09-22' },
    { project: 1, code: 'TF-1006', role: 'contributor', joined_at: '2026-10-01' },
    { project: 1, code: 'TF-1011', role: 'contributor', joined_at: '2026-10-02' },
    { project: 2, code: 'TF-1004', role: 'project_manager', joined_at: '2026-10-18' },
    { project: 2, code: 'TF-1002', role: 'lead', joined_at: '2026-10-20' },
    { project: 2, code: 'TF-1009', role: 'contributor', joined_at: '2026-11-01' },
    { project: 3, code: 'TF-1007', role: 'project_manager', joined_at: '2026-12-01' },
    { project: 3, code: 'TF-1010', role: 'lead', joined_at: '2026-12-03' },
    { project: 4, code: 'TF-1005', role: 'project_manager', joined_at: '2026-08-01' },
    { project: 4, code: 'TF-1006', role: 'viewer', joined_at: '2026-08-18' },
    { project: 5, code: 'TF-1004', role: 'project_manager', joined_at: '2026-06-20' },
    { project: 5, code: 'TF-1002', role: 'contributor', joined_at: '2026-07-02' },
  ];

  let nextMembershipId = 1;
  const memberships = [];
  for (const entry of seedMembers) {
    const empId = byCode(entry.code);
    if (!empId) continue;
    memberships.push({
      id: nextMembershipId++,
      project: entry.project,
      organization_membership: empId,
      role: entry.role,
      joined_at: entry.joined_at,
    });
  }

  const milestones = [
    {
      id: 1,
      project: 1,
      title: 'Gateway Architecture Sign-Off',
      description: 'Finalize routing spec, rate limits, and auth pass-through contracts.',
      due_date: '2026-10-25',
      status: 'completed',
      completed_at: '2026-10-24T15:30:00.000Z',
      created_at: '2026-09-25T09:00:00.000Z',
      updated_at: '2026-10-24T15:30:00.000Z',
    },
    {
      id: 2,
      project: 1,
      title: 'Staging Cutover & Load Testing',
      description: 'Mirror production traffic patterns and verify sub-150ms p95 latency.',
      due_date: '2026-12-30',
      status: 'in_progress',
      completed_at: null,
      created_at: '2026-10-26T10:00:00.000Z',
      updated_at: '2026-12-20T11:00:00.000Z',
    },
    {
      id: 3,
      project: 1,
      title: 'Production Rollout',
      description: 'Gradual canary release with rollback playbooks ready.',
      due_date: '2027-01-15',
      status: 'not_started',
      completed_at: null,
      created_at: '2026-11-01T09:00:00.000Z',
      updated_at: '2026-11-01T09:00:00.000Z',
    },
    {
      id: 4,
      project: 2,
      title: 'Token & Typography Audit',
      description: 'Document color, radius, and spacing tokens across all existing modules.',
      due_date: '2026-11-20',
      status: 'completed',
      completed_at: '2026-11-19T16:15:00.000Z',
      created_at: '2026-11-02T09:00:00.000Z',
      updated_at: '2026-11-19T16:15:00.000Z',
    },
    {
      id: 5,
      project: 2,
      title: 'Component Library Adoption',
      description: 'Migrate shared tables, dialogs, and filters to v2 standards.',
      due_date: '2027-01-12',
      status: 'in_progress',
      completed_at: null,
      created_at: '2026-11-21T10:00:00.000Z',
      updated_at: '2026-12-19T16:40:00.000Z',
    },
    {
      id: 6,
      project: 3,
      title: 'Executive Metrics Discovery',
      description: 'Collect reporting requirements from Operations, Product, and QA leads.',
      due_date: '2027-01-25',
      status: 'not_started',
      completed_at: null,
      created_at: '2026-12-05T09:00:00.000Z',
      updated_at: '2026-12-05T09:00:00.000Z',
    },
    {
      id: 7,
      project: 4,
      title: 'Nightly Suite Stabilization',
      description: 'Resolve flaky fixtures before resuming CI gate enforcement.',
      due_date: '2026-11-28',
      status: 'delayed',
      completed_at: null,
      created_at: '2026-09-01T10:00:00.000Z',
      updated_at: '2026-12-12T12:00:00.000Z',
    },
    {
      id: 8,
      project: 5,
      title: 'GA Release & Handoff',
      description: 'Ship refreshed onboarding experience and close launch retrospective.',
      due_date: '2026-10-30',
      status: 'completed',
      completed_at: '2026-10-29T17:00:00.000Z',
      created_at: '2026-07-05T10:00:00.000Z',
      updated_at: '2026-10-29T17:00:00.000Z',
    },
  ];

  const activities = [
    {
      id: 6,
      project: 1,
      action: 'milestone_updated',
      description: 'Moved "Staging Cutover & Load Testing" milestone to In Progress.',
      actor_name: 'Rohan Kulkarni',
      created_at: '2026-12-21T14:30:00.000Z',
    },
    {
      id: 5,
      project: 2,
      action: 'member_added',
      description: 'Added Daniel Ortiz (TF-1009) as Contributor to TEAM-002.',
      actor_name: 'Elena Brooks',
      created_at: '2026-12-19T16:40:00.000Z',
    },
    {
      id: 4,
      project: 3,
      action: 'project_created',
      description: "Created project 'Enterprise Reporting Suite' (TEAM-003).",
      actor_name: 'Alex Rivera',
      created_at: '2026-12-18T10:15:00.000Z',
    },
    {
      id: 3,
      project: 4,
      action: 'status_changed',
      description: 'Placed TEAM-004 on hold pending QA environment upgrade.',
      actor_name: 'Alex Rivera',
      created_at: '2026-12-12T12:00:00.000Z',
    },
    {
      id: 2,
      project: 2,
      action: 'milestone_completed',
      description: 'Completed milestone "Token & Typography Audit".',
      actor_name: 'Priya Nair',
      created_at: '2026-11-19T16:15:00.000Z',
    },
    {
      id: 1,
      project: 5,
      action: 'status_changed',
      description: 'Marked TEAM-005 (Workspace Onboarding Refresh) as Completed.',
      actor_name: 'Elena Brooks',
      created_at: '2026-10-29T17:00:00.000Z',
    },
  ];

  return {
    nextProjectId: projects.length + 1,
    nextMembershipId,
    nextMilestoneId: milestones.length + 1,
    nextActivityId: activities.length + 1,
    projects,
    memberships,
    milestones,
    activities,
  };
}

export function createProjectsStore(
  organizationsStore,
  teamsStore,
  filePath = DEFAULT_PROJECTS_FILE,
  { persist = true } = {}
) {
  let state;
  let taskProgressProvider = null;

  function load() {
    if (persist && fs.existsSync(filePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (parsed && Array.isArray(parsed.projects)) {
          return parsed;
        }
      } catch {
        // Fallback to seed
      }
    }
    const seeded = buildSeedState(organizationsStore, teamsStore);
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

  function recordActivity(projectId, action, description, actorName = 'Alex Rivera') {
    state.activities.unshift({
      id: state.nextActivityId++,
      project: projectId,
      action,
      description,
      actor_name: actorName,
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
      org_role: emp.role,
      org_role_label: emp.role_label,
      status: emp.status,
      status_label: emp.status_label,
    };
  }

  function isProjectOverdue(project) {
    if (!project.end_date) return false;
    if (project.archived || project.status === 'completed' || project.status === 'cancelled') {
      return false;
    }
    return project.end_date < todayIso();
  }

  function calculateProjectProgress(project) {
    const projectMilestones = state.milestones.filter((m) => m.project === project.id);
    const completedMilestones = projectMilestones.filter((m) => m.status === 'completed').length;
    const delayedMilestones = projectMilestones.filter((m) => m.status === 'delayed').length;

    if (typeof taskProgressProvider === 'function') {
      const live = taskProgressProvider(project.id);
      if (live) {
        return {
          project_id: project.id,
          project_key: project.project_key,
          task_module_ready: true,
          progress_percent: live.progress_percent,
          progress_status: live.progress_status,
          total_tasks: live.total_tasks,
          completed_tasks: live.completed_tasks,
          pending_tasks: live.pending_tasks,
          overdue_tasks: live.overdue_tasks,
          milestones_total: projectMilestones.length,
          milestones_completed: completedMilestones,
          milestones_delayed: delayedMilestones,
          message:
            live.total_tasks > 0
              ? `${live.completed_tasks} of ${live.total_tasks} active tasks completed.`
              : 'No active tasks assigned to this project yet.',
        };
      }
    }

    return {
      project_id: project.id,
      project_key: project.project_key,
      task_module_ready: false,
      progress_percent: null,
      progress_status: 'not_started',
      total_tasks: 0,
      completed_tasks: 0,
      pending_tasks: 0,
      overdue_tasks: 0,
      milestones_total: projectMilestones.length,
      milestones_completed: completedMilestones,
      milestones_delayed: delayedMilestones,
      message:
        'Task-based progress will calculate automatically once Phase 7 (Task Management) is connected.',
    };
  }

  function enrichProject(project) {
    const org = (() => {
      try {
        return organizationsStore.getOrganization(project.organization);
      } catch {
        return null;
      }
    })();
    const team = project.team ? teamsStore.getRawTeamById(project.team) : null;
    const validMemberships = state.memberships
      .filter((m) => m.project === project.id)
      .map((m) => ({ ...m, employee: getEmployeeSummary(m.organization_membership) }))
      .filter((m) => m.employee !== null);
    const projectMilestones = state.milestones.filter((m) => m.project === project.id);
    const progress = calculateProjectProgress(project);

    return {
      ...project,
      organization_name: org?.name || '',
      team_details: team
        ? { id: team.id, name: team.name, department: team.department, status: team.status }
        : null,
      manager_details: getEmployeeSummary(project.manager),
      status_label: PROJECT_STATUS_LABELS[project.status] || project.status,
      priority_label: PROJECT_PRIORITY_LABELS[project.priority] || project.priority,
      member_count: validMemberships.length,
      members_preview: validMemberships.slice(0, 4).map((m) => ({
        id: m.id,
        full_name: m.employee.full_name,
        employee_id: m.employee.employee_id,
        role: m.role,
      })),
      milestone_count: projectMilestones.length,
      completed_milestone_count: progress.milestones_completed,
      is_overdue: isProjectOverdue(project),
      progress,
    };
  }

  function enrichMembership(row) {
    const project = state.projects.find((p) => p.id === row.project);
    return {
      ...row,
      project_name: project?.name || '',
      project_key: project?.project_key || '',
      role_label: PROJECT_MEMBER_ROLE_LABELS[row.role] || row.role,
      employee: getEmployeeSummary(row.organization_membership),
    };
  }

  function enrichMilestone(row) {
    const project = state.projects.find((p) => p.id === row.project);
    const isOverdue =
      Boolean(row.due_date) &&
      row.status !== 'completed' &&
      row.due_date < todayIso();
    return {
      ...row,
      project_name: project?.name || '',
      project_key: project?.project_key || '',
      status_label: MILESTONE_STATUS_LABELS[row.status] || row.status,
      is_overdue: isOverdue,
    };
  }

  function findProjectOrThrow(projectId) {
    const idNum = Number(projectId);
    const match = state.projects.find((p) => p.id === idNum);
    if (!match) throw new ApiError(404, 'Project not found.');
    return match;
  }

  function findMilestoneOrThrow(milestoneId) {
    const idNum = Number(milestoneId);
    const match = state.milestones.find((m) => m.id === idNum);
    if (!match) throw new ApiError(404, 'Milestone not found.');
    return match;
  }

  function validateProjectPayload(payload, { partial = false, existing = null } = {}) {
    const errors = {};
    const result = {};

    const orgId =
      payload.organization !== undefined
        ? Number(payload.organization)
        : existing?.organization;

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

    if (
      existing &&
      payload.organization !== undefined &&
      Number(payload.organization) !== existing.organization
    ) {
      errors.organization = 'Project cannot be moved to a different organization.';
    }

    if (!partial || payload.name !== undefined) {
      const name = String(payload.name ?? '').trim();
      if (name.length < 2) {
        errors.name = 'Project name must be at least 2 characters.';
      } else if (
        orgId &&
        state.projects.some(
          (p) =>
            p.organization === orgId &&
            p.id !== existing?.id &&
            p.name.toLowerCase() === name.toLowerCase()
        )
      ) {
        errors.name = 'A project with this name already exists in this organization.';
      } else {
        result.name = name;
      }
    }

    if (!partial || payload.project_key !== undefined) {
      const key = normalizeProjectKey(payload.project_key);
      if (!isValidProjectKey(key)) {
        errors.project_key =
          'Project key must be 2–20 uppercase characters (letters, numbers, hyphens, underscores).';
      } else if (
        orgId &&
        state.projects.some(
          (p) =>
            p.organization === orgId &&
            p.id !== existing?.id &&
            normalizeProjectKey(p.project_key) === key
        )
      ) {
        errors.project_key = 'This project key is already used in this organization.';
      } else {
        result.project_key = key;
      }
    }

    if (payload.description !== undefined) {
      result.description = String(payload.description ?? '').trim();
    }

    if (payload.logo !== undefined) {
      const logo = validateSafeLogo(payload.logo);
      if (logo === null) {
        errors.logo = 'Logo URL must start with http://, https://, or /.';
      } else {
        result.logo = logo;
      }
    }

    if (payload.team !== undefined) {
      if (payload.team === null || payload.team === '') {
        result.team = null;
      } else {
        const teamId = Number(payload.team);
        const team = teamsStore.getRawTeamById(teamId);
        if (!team) {
          errors.team = 'Selected team was not found.';
        } else if (orgId && team.organization !== orgId) {
          errors.team = 'Assigned team must belong to the same organization.';
        } else {
          result.team = team.id;
        }
      }
    }

    if (payload.manager !== undefined) {
      if (payload.manager === null || payload.manager === '') {
        result.manager = null;
      } else {
        const managerId = Number(payload.manager);
        const emp = organizationsStore.getRawMembershipById(managerId);
        if (!emp) {
          errors.manager = 'Selected project manager was not found.';
        } else if (orgId && emp.organization !== orgId) {
          errors.manager = 'Project manager must belong to the same organization.';
        } else {
          result.manager = emp.id;
        }
      }
    }

    if (!partial || payload.start_date !== undefined) {
      const startDate = String(payload.start_date ?? '').trim();
      if (!startDate) {
        if (!partial) errors.start_date = 'Start date is required.';
        else result.start_date = null;
      } else if (!isValidIsoDate(startDate)) {
        errors.start_date = 'Enter a valid start date (YYYY-MM-DD).';
      } else {
        result.start_date = startDate;
      }
    }

    if (payload.end_date !== undefined) {
      const endDate = String(payload.end_date ?? '').trim();
      if (!endDate) {
        result.end_date = null;
      } else if (!isValidIsoDate(endDate)) {
        errors.end_date = 'Enter a valid end date (YYYY-MM-DD).';
      } else {
        result.end_date = endDate;
      }
    }

    const effectiveStart = result.start_date !== undefined ? result.start_date : existing?.start_date;
    const effectiveEnd = result.end_date !== undefined ? result.end_date : existing?.end_date;
    if (effectiveStart && effectiveEnd && effectiveEnd < effectiveStart) {
      errors.end_date = 'End date must be on or after the start date.';
    }

    if (!partial || payload.priority !== undefined) {
      const priority = String(payload.priority ?? 'medium').trim();
      if (!PROJECT_PRIORITIES.includes(priority)) {
        errors.priority = 'Select a valid priority.';
      } else {
        result.priority = priority;
      }
    }

    if (!partial || payload.status !== undefined) {
      const status = String(payload.status ?? 'planning').trim();
      if (!PROJECT_STATUSES.includes(status)) {
        errors.status = 'Select a valid project status.';
      } else {
        result.status = status;
      }
    }

    if (payload.budget !== undefined) {
      if (payload.budget === null || String(payload.budget).trim() === '') {
        result.budget = null;
      } else {
        const parsedBudget = Number(payload.budget);
        if (!Number.isFinite(parsedBudget) || parsedBudget < 0) {
          errors.budget = 'Budget must be a non-negative number.';
        } else {
          result.budget = parsedBudget.toFixed(2);
        }
      }
    }

    if (payload.archived !== undefined) {
      result.archived = Boolean(payload.archived);
    }

    if (payload.member_ids !== undefined) {
      if (!Array.isArray(payload.member_ids)) {
        errors.member_ids = 'Member IDs must be a list.';
      } else {
        const unique = Array.from(new Set(payload.member_ids.map(Number).filter(Boolean)));
        for (const mid of unique) {
          const emp = organizationsStore.getRawMembershipById(mid);
          if (!emp) {
            errors.member_ids = 'One or more selected employees were not found.';
            break;
          }
          if (orgId && emp.organization !== orgId) {
            errors.member_ids = 'Cannot assign employees from another organization.';
            break;
          }
        }
        if (!errors.member_ids) {
          result.member_ids = unique;
        }
      }
    }

    if (Object.keys(errors).length > 0) {
      throw new ApiError(400, 'Please fix the highlighted project fields.', errors);
    }

    return result;
  }

  function validateMilestonePayload(payload, { partial = false } = {}) {
    const errors = {};
    const result = {};

    if (!partial || payload.title !== undefined) {
      const title = String(payload.title ?? '').trim();
      if (title.length < 2) {
        errors.title = 'Milestone title must be at least 2 characters.';
      } else {
        result.title = title;
      }
    }

    if (payload.description !== undefined) {
      result.description = String(payload.description ?? '').trim();
    }

    if (!partial || payload.due_date !== undefined) {
      const dueDate = String(payload.due_date ?? '').trim();
      if (!isValidIsoDate(dueDate)) {
        errors.due_date = 'Enter a valid due date (YYYY-MM-DD).';
      } else {
        result.due_date = dueDate;
      }
    }

    if (!partial || payload.status !== undefined) {
      const status = String(payload.status ?? 'not_started').trim();
      if (!MILESTONE_STATUSES.includes(status)) {
        errors.status = 'Select a valid milestone status.';
      } else {
        result.status = status;
      }
    }

    if (Object.keys(errors).length > 0) {
      throw new ApiError(400, 'Please fix the highlighted milestone fields.', errors);
    }

    return result;
  }

  state = load();

  // Wire live project counts back into Organization and Team statistics
  if (typeof organizationsStore.setProjectCountProvider === 'function') {
    organizationsStore.setProjectCountProvider((orgId) =>
      state.projects.filter((p) => p.organization === Number(orgId) && !p.archived).length
    );
  }
  if (typeof teamsStore.setProjectCountProvider === 'function') {
    teamsStore.setProjectCountProvider((teamId) =>
      state.projects.filter((p) => p.team === Number(teamId) && !p.archived).length
    );
  }

  return {
    getStatistics(orgId) {
      const org = orgId
        ? (() => {
            try {
              return organizationsStore.getOrganization(Number(orgId));
            } catch {
              throw new ApiError(400, 'Organization does not exist.', {
                organization: 'Invalid organization ID.',
              });
            }
          })()
        : organizationsStore.listOrganizations().results[0];

      if (!org) {
        return {
          organization_id: null,
          organization_name: '',
          total_projects: 0,
          active_projects: 0,
          planning_projects: 0,
          on_hold_projects: 0,
          completed_projects: 0,
          cancelled_projects: 0,
          archived_projects: 0,
          overdue_projects: 0,
          upcoming_deadlines_count: 0,
          status_distribution: [],
          priority_distribution: [],
          upcoming_deadlines: [],
          recent_activities: [],
          milestones_summary: { total: 0, completed: 0, in_progress: 0, delayed: 0 },
          task_module_ready: false,
        };
      }

      const orgProjects = state.projects.filter((p) => p.organization === org.id);
      const nonArchived = orgProjects.filter((p) => !p.archived);
      const orgProjectIds = new Set(orgProjects.map((p) => p.id));

      const today = todayIso();
      const soon = new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10);

      const overdueProjects = nonArchived.filter(isProjectOverdue);
      const upcomingDeadlines = nonArchived
        .filter(
          (p) =>
            p.end_date &&
            p.end_date >= today &&
            p.end_date <= soon &&
            p.status !== 'completed' &&
            p.status !== 'cancelled'
        )
        .sort((a, b) => a.end_date.localeCompare(b.end_date))
        .slice(0, 6)
        .map((p) => ({
          id: p.id,
          name: p.name,
          project_key: p.project_key,
          end_date: p.end_date,
          priority: p.priority,
          priority_label: PROJECT_PRIORITY_LABELS[p.priority] || p.priority,
          status: p.status,
          status_label: PROJECT_STATUS_LABELS[p.status] || p.status,
          team_name: p.team ? teamsStore.getRawTeamById(p.team)?.name || '' : '',
        }));

      const statusDistribution = PROJECT_STATUSES.map((status) => ({
        status,
        label: PROJECT_STATUS_LABELS[status],
        count: nonArchived.filter((p) => p.status === status).length,
      }));

      const priorityDistribution = PROJECT_PRIORITIES.map((priority) => ({
        priority,
        label: PROJECT_PRIORITY_LABELS[priority],
        count: nonArchived.filter((p) => p.priority === priority).length,
      }));

      const orgMilestones = state.milestones.filter((m) => orgProjectIds.has(m.project));
      const recentActivities = state.activities
        .filter((a) => orgProjectIds.has(a.project))
        .slice(0, 10)
        .map((a) => {
          const proj = orgProjects.find((p) => p.id === a.project);
          return {
            ...a,
            project_name: proj?.name || '',
            project_key: proj?.project_key || '',
          };
        });

      return {
        organization_id: org.id,
        organization_name: org.name,
        total_projects: nonArchived.length,
        active_projects: nonArchived.filter((p) => p.status === 'active').length,
        planning_projects: nonArchived.filter((p) => p.status === 'planning').length,
        on_hold_projects: nonArchived.filter((p) => p.status === 'on_hold').length,
        completed_projects: nonArchived.filter((p) => p.status === 'completed').length,
        cancelled_projects: nonArchived.filter((p) => p.status === 'cancelled').length,
        archived_projects: orgProjects.filter((p) => p.archived).length,
        overdue_projects: overdueProjects.length,
        upcoming_deadlines_count: upcomingDeadlines.length,
        status_distribution: statusDistribution,
        priority_distribution: priorityDistribution,
        upcoming_deadlines: upcomingDeadlines,
        recent_activities: recentActivities,
        milestones_summary: {
          total: orgMilestones.length,
          completed: orgMilestones.filter((m) => m.status === 'completed').length,
          in_progress: orgMilestones.filter((m) => m.status === 'in_progress').length,
          delayed: orgMilestones.filter((m) => m.status === 'delayed').length,
        },
        task_module_ready: false,
      };
    },

    listProjects({
      organization = null,
      search = '',
      status = 'all',
      priority = 'all',
      team = 'all',
      archived = 'false',
      sort = '-created_at',
      page = 1,
      pageSize = 9,
    } = {}) {
      let base = state.projects.map(enrichProject);
      if (organization) {
        const orgNum = Number(organization);
        base = base.filter((p) => p.organization === orgNum);
      }

      if (archived === 'true') {
        base = base.filter((p) => p.archived);
      } else if (archived !== 'all') {
        base = base.filter((p) => !p.archived);
      }

      const q = String(search || '').trim().toLowerCase();
      const statusFilter = String(status || 'all').trim();
      const priorityFilter = String(priority || 'all').trim();
      const teamFilter = String(team || 'all').trim();

      const filtered = base.filter((p) => {
        if (statusFilter && statusFilter !== 'all' && p.status !== statusFilter) return false;
        if (priorityFilter && priorityFilter !== 'all' && p.priority !== priorityFilter) {
          return false;
        }
        if (teamFilter && teamFilter !== 'all' && String(p.team || '') !== teamFilter) {
          return false;
        }
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.project_key.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          (p.team_details?.name || '').toLowerCase().includes(q) ||
          (p.manager_details?.full_name || '').toLowerCase().includes(q)
        );
      });

      const desc = String(sort || '').startsWith('-');
      const key = desc ? String(sort).slice(1) : String(sort || 'created_at');
      filtered.sort((a, b) => {
        let cmp = 0;
        if (key === 'end_date' || key === 'deadline') {
          const aVal = a.end_date || '9999-12-31';
          const bVal = b.end_date || '9999-12-31';
          cmp = aVal.localeCompare(bVal);
        } else if (key === 'name' || key === 'project_key' || key === 'created_at' || key === 'status' || key === 'priority') {
          cmp = String(a[key] || '').localeCompare(String(b[key] || ''));
        } else {
          cmp = String(a.created_at || '').localeCompare(String(b.created_at || ''));
        }
        return desc ? -cmp : cmp;
      });

      const safePageSize = Math.min(Math.max(Number(pageSize) || 9, 1), 50);
      const totalPages = Math.max(1, Math.ceil(filtered.length / safePageSize));
      const safePage = Math.min(Math.max(Number(page) || 1, 1), totalPages);
      const start = (safePage - 1) * safePageSize;

      return {
        count: filtered.length,
        page: safePage,
        page_size: safePageSize,
        total_pages: totalPages,
        results: filtered.slice(start, start + safePageSize),
      };
    },

    listAllMilestones(organizationId) {
      let projects = state.projects;
      if (organizationId) {
        projects = projects.filter((p) => p.organization === Number(organizationId) && !p.archived);
      } else {
        projects = projects.filter((p) => !p.archived);
      }
      const projectIds = new Set(projects.map((p) => p.id));
      const rows = state.milestones
        .filter((m) => projectIds.has(m.project))
        .map(enrichMilestone)
        .sort((a, b) => String(a.due_date || '').localeCompare(String(b.due_date || '')));
      return { count: rows.length, results: rows };
    },

    getProject(projectId) {
      return enrichProject(findProjectOrThrow(projectId));
    },

    createProject(payload) {
      const data = validateProjectPayload(payload, { partial: false });
      const now = new Date().toISOString();
      const project = {
        id: state.nextProjectId++,
        organization: data.organization,
        team: data.team ?? null,
        manager: data.manager ?? null,
        name: data.name,
        project_key: data.project_key,
        description: data.description || '',
        logo: data.logo || '',
        start_date: data.start_date,
        end_date: data.end_date ?? null,
        priority: data.priority || 'medium',
        status: data.status || 'planning',
        budget: data.budget ?? null,
        archived: Boolean(data.archived),
        created_at: now,
        updated_at: now,
      };
      state.projects.push(project);

      const memberIds = Array.isArray(data.member_ids) ? [...data.member_ids] : [];
      if (project.manager && !memberIds.includes(project.manager)) {
        memberIds.unshift(project.manager);
      }

      for (const empId of memberIds) {
        const exists = state.memberships.some(
          (m) => m.project === project.id && m.organization_membership === empId
        );
        if (exists) continue;
        state.memberships.push({
          id: state.nextMembershipId++,
          project: project.id,
          organization_membership: empId,
          role: empId === project.manager ? 'project_manager' : 'contributor',
          joined_at: todayIso(),
        });
      }

      recordActivity(
        project.id,
        'project_created',
        `Created project '${project.name}' (${project.project_key}).`
      );
      save();
      return enrichProject(project);
    },

    updateProject(projectId, payload, { partial = false } = {}) {
      const existing = findProjectOrThrow(projectId);
      const data = validateProjectPayload(payload, { partial, existing });
      const prevStatus = existing.status;
      const prevArchived = existing.archived;
      const prevManager = existing.manager;

      Object.assign(existing, {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.project_key !== undefined ? { project_key: data.project_key } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.logo !== undefined ? { logo: data.logo } : {}),
        ...(data.team !== undefined ? { team: data.team } : {}),
        ...(data.manager !== undefined ? { manager: data.manager } : {}),
        ...(data.start_date !== undefined ? { start_date: data.start_date } : {}),
        ...(data.end_date !== undefined ? { end_date: data.end_date } : {}),
        ...(data.priority !== undefined ? { priority: data.priority } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.budget !== undefined ? { budget: data.budget } : {}),
        ...(data.archived !== undefined ? { archived: data.archived } : {}),
        updated_at: new Date().toISOString(),
      });

      if (data.manager !== undefined && data.manager !== prevManager && existing.manager) {
        const managerMem = state.memberships.find(
          (m) => m.project === existing.id && m.organization_membership === existing.manager
        );
        if (managerMem) {
          managerMem.role = 'project_manager';
        } else {
          state.memberships.push({
            id: state.nextMembershipId++,
            project: existing.id,
            organization_membership: existing.manager,
            role: 'project_manager',
            joined_at: todayIso(),
          });
        }
      }

      if (data.archived !== undefined && data.archived !== prevArchived) {
        recordActivity(
          existing.id,
          data.archived ? 'project_archived' : 'project_restored',
          `${data.archived ? 'Archived' : 'Restored'} project '${existing.name}'.`
        );
      } else if (data.status !== undefined && data.status !== prevStatus) {
        recordActivity(
          existing.id,
          'status_changed',
          `Changed status from ${PROJECT_STATUS_LABELS[prevStatus]} to ${PROJECT_STATUS_LABELS[existing.status]}.`
        );
      } else {
        recordActivity(
          existing.id,
          'project_updated',
          `Updated project '${existing.name}' details and configuration.`
        );
      }

      save();
      return enrichProject(existing);
    },

    deleteProject(projectId) {
      const existing = findProjectOrThrow(projectId);
      state.projects = state.projects.filter((p) => p.id !== existing.id);
      state.memberships = state.memberships.filter((m) => m.project !== existing.id);
      state.milestones = state.milestones.filter((m) => m.project !== existing.id);
      state.activities = state.activities.filter((a) => a.project !== existing.id);
      save();
    },

    listMembers(projectId, { search = '' } = {}) {
      const project = findProjectOrThrow(projectId);
      const q = String(search || '').trim().toLowerCase();
      const rows = state.memberships
        .filter((m) => m.project === project.id)
        .map(enrichMembership)
        .filter((m) => m.employee !== null)
        .filter((m) => {
          if (!q) return true;
          return (
            m.employee.full_name.toLowerCase().includes(q) ||
            m.employee.employee_id.toLowerCase().includes(q) ||
            m.employee.job_title.toLowerCase().includes(q) ||
            m.role_label.toLowerCase().includes(q)
          );
        });
      return { count: rows.length, results: rows };
    },

    addMember(projectId, payload) {
      const project = findProjectOrThrow(projectId);
      const empId = Number(payload.organization_membership);
      if (!empId) {
        throw new ApiError(400, 'Select an employee to add.', {
          organization_membership: 'Employee is required.',
        });
      }
      const emp = organizationsStore.getRawMembershipById(empId);
      if (!emp) {
        throw new ApiError(400, 'Employee not found.', {
          organization_membership: 'Employee does not exist.',
        });
      }
      if (emp.organization !== project.organization) {
        throw new ApiError(
          400,
          'Only employees from this organization can be assigned to this project.',
          { organization_membership: 'Cross-organization assignment is not allowed.' }
        );
      }
      if (
        state.memberships.some(
          (m) => m.project === project.id && m.organization_membership === emp.id
        )
      ) {
        throw new ApiError(400, 'This employee is already assigned to this project.', {
          organization_membership: 'Duplicate membership is not allowed.',
        });
      }

      const role = String(payload.role || 'contributor').trim();
      if (!PROJECT_MEMBER_ROLES.includes(role)) {
        throw new ApiError(400, 'Select a valid project role.', { role: 'Invalid role.' });
      }

      const row = {
        id: state.nextMembershipId++,
        project: project.id,
        organization_membership: emp.id,
        role,
        joined_at: isValidIsoDate(payload.joined_at) ? payload.joined_at : todayIso(),
      };
      state.memberships.unshift(row);

      if (role === 'project_manager' && !project.manager) {
        project.manager = emp.id;
        project.updated_at = new Date().toISOString();
      }

      recordActivity(
        project.id,
        'member_added',
        `Added ${emp.full_name} (${emp.employee_id}) as ${PROJECT_MEMBER_ROLE_LABELS[role]}.`
      );
      save();
      return enrichMembership(row);
    },

    updateMember(projectId, memberId, payload) {
      const project = findProjectOrThrow(projectId);
      const idNum = Number(memberId);
      const row = state.memberships.find((m) => m.project === project.id && m.id === idNum);
      if (!row) throw new ApiError(404, 'Project membership not found.');

      const nextRole = payload.role !== undefined ? String(payload.role).trim() : row.role;
      if (!PROJECT_MEMBER_ROLES.includes(nextRole)) {
        throw new ApiError(400, 'Select a valid project role.', { role: 'Invalid role.' });
      }

      const emp = organizationsStore.getRawMembershipById(row.organization_membership);
      row.role = nextRole;
      if (nextRole === 'project_manager') {
        project.manager = row.organization_membership;
        project.updated_at = new Date().toISOString();
      }

      recordActivity(
        project.id,
        'member_role_updated',
        `Updated role for ${emp?.full_name || 'Member'} to ${PROJECT_MEMBER_ROLE_LABELS[nextRole]}.`
      );
      save();
      return enrichMembership(row);
    },

    removeMember(projectId, memberId) {
      const project = findProjectOrThrow(projectId);
      const idNum = Number(memberId);
      const row = state.memberships.find((m) => m.project === project.id && m.id === idNum);
      if (!row) throw new ApiError(404, 'Project membership not found.');

      const emp = organizationsStore.getRawMembershipById(row.organization_membership);
      if (project.manager === row.organization_membership) {
        project.manager = null;
        project.updated_at = new Date().toISOString();
      }
      state.memberships = state.memberships.filter((m) => m.id !== row.id);
      recordActivity(
        project.id,
        'member_removed',
        `Removed ${emp?.full_name || 'Member'} (${emp?.employee_id || ''}) from project.`
      );
      save();
    },

    listMilestones(projectId) {
      const project = findProjectOrThrow(projectId);
      const rows = state.milestones
        .filter((m) => m.project === project.id)
        .map(enrichMilestone)
        .sort((a, b) => String(a.due_date || '').localeCompare(String(b.due_date || '')));
      return { count: rows.length, results: rows };
    },

    createMilestone(projectId, payload) {
      const project = findProjectOrThrow(projectId);
      const data = validateMilestonePayload(payload, { partial: false });
      const now = new Date().toISOString();
      const status = data.status || 'not_started';
      const row = {
        id: state.nextMilestoneId++,
        project: project.id,
        title: data.title,
        description: data.description || '',
        due_date: data.due_date,
        status,
        completed_at: status === 'completed' ? now : null,
        created_at: now,
        updated_at: now,
      };
      state.milestones.push(row);
      recordActivity(
        project.id,
        'milestone_created',
        `Added milestone "${row.title}" due ${row.due_date}.`
      );
      save();
      return enrichMilestone(row);
    },

    updateMilestone(milestoneId, payload) {
      const existing = findMilestoneOrThrow(milestoneId);
      const data = validateMilestonePayload(payload, { partial: true });
      const prevStatus = existing.status;
      const now = new Date().toISOString();

      Object.assign(existing, {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.due_date !== undefined ? { due_date: data.due_date } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        updated_at: now,
      });

      if (data.status !== undefined && data.status !== prevStatus) {
        if (data.status === 'completed') {
          existing.completed_at = now;
          recordActivity(
            existing.project,
            'milestone_completed',
            `Completed milestone "${existing.title}".`
          );
        } else {
          existing.completed_at = null;
          recordActivity(
            existing.project,
            'milestone_updated',
            `Moved milestone "${existing.title}" to ${MILESTONE_STATUS_LABELS[data.status]}.`
          );
        }
      } else {
        recordActivity(
          existing.project,
          'milestone_updated',
          `Updated milestone "${existing.title}".`
        );
      }

      save();
      return enrichMilestone(existing);
    },

    deleteMilestone(milestoneId) {
      const existing = findMilestoneOrThrow(milestoneId);
      state.milestones = state.milestones.filter((m) => m.id !== existing.id);
      recordActivity(
        existing.project,
        'milestone_deleted',
        `Deleted milestone "${existing.title}".`
      );
      save();
    },

    getActivities(projectId) {
      const project = findProjectOrThrow(projectId);
      const rows = state.activities
        .filter((a) => a.project === project.id)
        .map((a) => ({
          ...a,
          project_name: project.name,
          project_key: project.project_key,
        }));
      return { count: rows.length, results: rows };
    },

    getProgress(projectId) {
      const project = findProjectOrThrow(projectId);
      return calculateProjectProgress(project);
    },

    setTaskProgressProvider(fn) {
      taskProgressProvider = fn;
    },

    getRawProjectById(projectId) {
      const idNum = Number(projectId);
      return state.projects.find((p) => p.id === idNum) || null;
    },

    getRawProjectsByOrganization(orgId) {
      const idNum = Number(orgId);
      return state.projects.filter((p) => p.organization === idNum);
    },
  };
}
