import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ApiError } from './organizationsStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_TEAMS_FILE = path.resolve(__dirname, '..', 'data', 'teams.store.json');

export const TEAM_STATUSES = ['active', 'inactive', 'archived'];

export const TEAM_STATUS_LABELS = {
  active: 'Active',
  inactive: 'Inactive',
  archived: 'Archived',
};

export const TEAM_MEMBER_ROLES = [
  'team_leader',
  'senior_member',
  'member',
  'contributor',
];

export const TEAM_MEMBER_ROLE_LABELS = {
  team_leader: 'Team Leader',
  senior_member: 'Senior Member',
  member: 'Member',
  contributor: 'Contributor',
};

function slugify(input) {
  return (
    String(input || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'team'
  );
}

function validateSafeAvatar(value) {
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

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function buildSeedState(organizationsStore) {
  const orgsData = organizationsStore.listOrganizations();
  const primaryOrg =
    orgsData.results.find((o) => o.id === 1) ||
    orgsData.results[orgsData.results.length - 1];
  if (!primaryOrg) {
    return {
      nextTeamId: 1,
      nextMembershipId: 1,
      nextActivityId: 1,
      teams: [],
      memberships: [],
      activities: [],
    };
  }

  const orgMembers = organizationsStore.getRawMembersByOrganization(primaryOrg.id);
  const byCode = (code) => orgMembers.find((m) => m.employee_id === code)?.id || null;

  const teams = [
    {
      id: 1,
      organization: primaryOrg.id,
      name: 'Core Platform Engineering',
      slug: 'core-platform-engineering',
      description:
        'Builds core APIs, scalable infrastructure, and shared developer tooling powering TeamFlow.',
      avatar: '',
      department: 'Engineering',
      leader: byCode('TF-1003'),
      status: 'active',
      created_at: '2025-02-10T09:00:00.000Z',
      updated_at: '2026-12-20T14:20:00.000Z',
    },
    {
      id: 2,
      organization: primaryOrg.id,
      name: 'Frontend Experience Squad',
      slug: 'frontend-experience-squad',
      description:
        'Owns the React application architecture, design system components, and responsive web experience.',
      avatar: '',
      department: 'Engineering',
      leader: byCode('TF-1002'),
      status: 'active',
      created_at: '2025-02-18T10:30:00.000Z',
      updated_at: '2026-12-19T11:45:00.000Z',
    },
    {
      id: 3,
      organization: primaryOrg.id,
      name: 'Product Design Studio',
      slug: 'product-design-studio',
      description:
        'Leads UX research, wireframing, accessibility reviews, and cohesive SaaS interface standards.',
      avatar: '',
      department: 'Design',
      leader: byCode('TF-1004'),
      status: 'active',
      created_at: '2025-03-04T08:15:00.000Z',
      updated_at: '2026-12-18T16:10:00.000Z',
    },
    {
      id: 4,
      organization: primaryOrg.id,
      name: 'Product Strategy & Analytics',
      slug: 'product-strategy-analytics',
      description:
        'Coordinates roadmap planning, delivery metrics, and cross-functional stakeholder alignment.',
      avatar: '',
      department: 'Product',
      leader: byCode('TF-1007'),
      status: 'active',
      created_at: '2025-04-12T12:00:00.000Z',
      updated_at: '2026-12-17T09:05:00.000Z',
    },
    {
      id: 5,
      organization: primaryOrg.id,
      name: 'Quality & Release Guild',
      slug: 'quality-release-guild',
      description:
        'Automates end-to-end verification, regression suites, and production release readiness.',
      avatar: '',
      department: 'Quality Assurance',
      leader: byCode('TF-1005'),
      status: 'inactive',
      created_at: '2025-05-20T15:00:00.000Z',
      updated_at: '2026-12-10T10:00:00.000Z',
    },
  ];

  const seedMembers = [
    { team: 1, code: 'TF-1003', role: 'team_leader', joined_at: '2025-02-10' },
    { team: 1, code: 'TF-1006', role: 'senior_member', joined_at: '2025-03-20' },
    { team: 1, code: 'TF-1011', role: 'member', joined_at: '2025-08-26' },
    { team: 2, code: 'TF-1002', role: 'team_leader', joined_at: '2025-02-18' },
    { team: 2, code: 'TF-1006', role: 'contributor', joined_at: '2025-04-01' },
    { team: 3, code: 'TF-1004', role: 'team_leader', joined_at: '2025-03-04' },
    { team: 3, code: 'TF-1009', role: 'member', joined_at: '2025-06-12' },
    { team: 4, code: 'TF-1007', role: 'team_leader', joined_at: '2025-04-12' },
    { team: 4, code: 'TF-1010', role: 'member', joined_at: '2025-07-19' },
    { team: 5, code: 'TF-1005', role: 'team_leader', joined_at: '2025-05-20' },
  ];

  let nextMembershipId = 1;
  const memberships = [];
  for (const entry of seedMembers) {
    const empId = byCode(entry.code);
    if (!empId) continue;
    memberships.push({
      id: nextMembershipId++,
      team: entry.team,
      organization_membership: empId,
      role: entry.role,
      joined_at: entry.joined_at,
    });
  }

  const activities = [
    {
      id: 5,
      team: 1,
      action: 'member_added',
      description: 'Added Liam Carter (TF-1011) to Core Platform Engineering.',
      actor_name: 'Alex Rivera',
      created_at: '2026-12-21T10:30:00.000Z',
    },
    {
      id: 4,
      team: 3,
      action: 'team_updated',
      description: 'Updated Product Design Studio description and scope.',
      actor_name: 'Elena Brooks',
      created_at: '2026-12-18T16:10:00.000Z',
    },
    {
      id: 3,
      team: 2,
      action: 'member_added',
      description: 'Added Sofia Kim (TF-1006) as Contributor to Frontend Experience Squad.',
      actor_name: 'Priya Nair',
      created_at: '2026-12-16T09:40:00.000Z',
    },
    {
      id: 2,
      team: 5,
      action: 'team_updated',
      description: 'Set Quality & Release Guild status to Inactive pending next release cycle.',
      actor_name: 'Alex Rivera',
      created_at: '2026-12-10T10:00:00.000Z',
    },
    {
      id: 1,
      team: 1,
      action: 'team_created',
      description: "Created team 'Core Platform Engineering' in Engineering.",
      actor_name: 'Alex Rivera',
      created_at: '2025-02-10T09:00:00.000Z',
    },
  ];

  return {
    nextTeamId: teams.length + 1,
    nextMembershipId,
    nextActivityId: activities.length + 1,
    teams,
    memberships,
    activities,
  };
}

export function createTeamsStore(
  organizationsStore,
  filePath = DEFAULT_TEAMS_FILE,
  { persist = true } = {}
) {
  let state;
  let projectCountProvider = null;
  let taskWorkloadProvider = null;

  function load() {
    if (persist && fs.existsSync(filePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (parsed && Array.isArray(parsed.teams)) {
          return parsed;
        }
      } catch {
        // Fallback to seed
      }
    }
    const seeded = buildSeedState(organizationsStore);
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

  function recordActivity(teamId, action, description, actorName = 'Alex Rivera') {
    state.activities.unshift({
      id: state.nextActivityId++,
      team: teamId,
      action,
      description,
      actor_name: actorName,
      created_at: new Date().toISOString(),
    });
  }

  function makeUniqueSlug(orgId, name, excludeId = null) {
    const base = slugify(name);
    let candidate = base;
    let counter = 1;
    while (
      state.teams.some(
        (t) => t.organization === orgId && t.id !== excludeId && t.slug === candidate
      )
    ) {
      counter += 1;
      candidate = `${base}-${counter}`;
    }
    return candidate;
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
      phone: emp.phone || '',
      job_title: emp.job_title,
      department: emp.department,
      org_role: emp.role,
      org_role_label: emp.role_label,
      status: emp.status,
      status_label: emp.status_label,
    };
  }

  function enrichTeam(team) {
    const org = (() => {
      try {
        return organizationsStore.getOrganization(team.organization);
      } catch {
        return null;
      }
    })();
    const memberCount = state.memberships.filter(
      (m) => m.team === team.id && organizationsStore.getRawMembershipById(m.organization_membership)
    ).length;

    return {
      ...team,
      organization_name: org?.name || '',
      status_label: TEAM_STATUS_LABELS[team.status] || team.status,
      leader_details: getEmployeeSummary(team.leader),
      member_count: memberCount,
    };
  }

  function enrichMembership(row) {
    const team = state.teams.find((t) => t.id === row.team);
    return {
      ...row,
      team_name: team?.name || '',
      department: team?.department || '',
      role_label: TEAM_MEMBER_ROLE_LABELS[row.role] || row.role,
      employee: getEmployeeSummary(row.organization_membership),
    };
  }

  function findTeamOrThrow(teamId) {
    const idNum = Number(teamId);
    const match = state.teams.find((t) => t.id === idNum);
    if (!match) throw new ApiError(404, 'Team not found.');
    return match;
  }

  function validateOrgExists(orgId) {
    const idNum = Number(orgId);
    if (!idNum) throw new ApiError(400, 'Organization is required.', { organization: 'Select an organization.' });
    try {
      return organizationsStore.getOrganization(idNum);
    } catch {
      throw new ApiError(400, 'Organization does not exist.', { organization: 'Invalid organization ID.' });
    }
  }

  function validateTeamPayload(payload, { partial = false, existingTeam = null } = {}) {
    const errors = {};
    const result = {};

    const orgId =
      payload.organization !== undefined
        ? Number(payload.organization)
        : existingTeam?.organization;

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

    if (existingTeam && payload.organization !== undefined && Number(payload.organization) !== existingTeam.organization) {
      errors.organization = 'Team cannot be moved to a different organization.';
    }

    if (!partial || payload.name !== undefined) {
      const name = String(payload.name ?? '').trim();
      if (name.length < 2) {
        errors.name = 'Team name must be at least 2 characters.';
      } else if (
        orgId &&
        state.teams.some(
          (t) =>
            t.organization === orgId &&
            t.id !== existingTeam?.id &&
            t.name.toLowerCase() === name.toLowerCase()
        )
      ) {
        errors.name = 'A team with this name already exists in this organization.';
      } else {
        result.name = name;
      }
    }

    if (payload.description !== undefined) {
      result.description = String(payload.description ?? '').trim();
    }

    if (payload.avatar !== undefined) {
      const avatar = validateSafeAvatar(payload.avatar);
      if (avatar === null) {
        errors.avatar = 'Avatar URL must start with http://, https://, or /.';
      } else {
        result.avatar = avatar;
      }
    }

    if (!partial || payload.department !== undefined) {
      const dept = String(payload.department ?? '').trim();
      if (!dept) errors.department = 'Department is required.';
      else result.department = dept;
    }

    if (!partial || payload.status !== undefined) {
      const st = String(payload.status ?? 'active').trim();
      if (!TEAM_STATUSES.includes(st)) errors.status = 'Select a valid team status.';
      else result.status = st;
    }

    if (payload.leader !== undefined) {
      if (payload.leader === null || payload.leader === '') {
        result.leader = null;
      } else {
        const leaderId = Number(payload.leader);
        const emp = organizationsStore.getRawMembershipById(leaderId);
        if (!emp) {
          errors.leader = 'Selected team leader was not found.';
        } else if (orgId && emp.organization !== orgId) {
          errors.leader = 'Team leader must belong to the same organization.';
        } else {
          result.leader = emp.id;
        }
      }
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
      throw new ApiError(400, 'Please fix the highlighted team fields.', errors);
    }

    return result;
  }

  state = load();

  // Wire live team count back into Organizations statistics
  if (typeof organizationsStore.setTeamCountProvider === 'function') {
    organizationsStore.setTeamCountProvider((orgId) =>
      state.teams.filter((t) => t.organization === Number(orgId)).length
    );
  }

  return {
    getOverview(orgId) {
      const org = orgId
        ? validateOrgExists(orgId)
        : organizationsStore.listOrganizations().results[0];

      if (!org) {
        return {
          organization_id: null,
          organization_name: '',
          total_teams: 0,
          active_teams: 0,
          inactive_teams: 0,
          archived_teams: 0,
          total_team_members: 0,
          unique_assigned_employees: 0,
          total_employees: 0,
          available_employees: 0,
          average_team_size: 0,
          departments: [],
          recent_activities: [],
        };
      }

      const orgTeams = state.teams.filter((t) => t.organization === org.id);
      const orgTeamIds = new Set(orgTeams.map((t) => t.id));
      const orgEmployees = organizationsStore.getRawMembersByOrganization(org.id);
      const validEmpIds = new Set(orgEmployees.map((e) => e.id));

      const validMemberships = state.memberships.filter(
        (m) => orgTeamIds.has(m.team) && validEmpIds.has(m.organization_membership)
      );
      const assignedEmpIds = new Set(
        validMemberships.map((m) => m.organization_membership)
      );

      const deptMap = new Map();
      for (const t of orgTeams) {
        const entry = deptMap.get(t.department) || {
          department: t.department,
          teams: 0,
          members: 0,
        };
        entry.teams += 1;
        entry.members += validMemberships.filter((m) => m.team === t.id).length;
        deptMap.set(t.department, entry);
      }

      const recentActivities = state.activities
        .filter((a) => orgTeamIds.has(a.team))
        .slice(0, 10)
        .map((a) => ({
          ...a,
          team_name: orgTeams.find((t) => t.id === a.team)?.name || '',
        }));

      return {
        organization_id: org.id,
        organization_name: org.name,
        total_teams: orgTeams.length,
        active_teams: orgTeams.filter((t) => t.status === 'active').length,
        inactive_teams: orgTeams.filter((t) => t.status === 'inactive').length,
        archived_teams: orgTeams.filter((t) => t.status === 'archived').length,
        total_team_members: validMemberships.length,
        unique_assigned_employees: assignedEmpIds.size,
        total_employees: orgEmployees.length,
        available_employees: Math.max(orgEmployees.length - assignedEmpIds.size, 0),
        average_team_size: orgTeams.length
          ? Number((validMemberships.length / orgTeams.length).toFixed(1))
          : 0,
        departments: Array.from(deptMap.values()).sort((a, b) =>
          a.department.localeCompare(b.department)
        ),
        recent_activities: recentActivities,
      };
    },

    listTeams({ organization = null, search = '', department = 'all', status = 'all', sort = 'name', page = 1, pageSize = 9 } = {}) {
      let base = state.teams.map(enrichTeam);
      if (organization) {
        const orgNum = Number(organization);
        base = base.filter((t) => t.organization === orgNum);
      }

      const departments = Array.from(new Set(base.map((t) => t.department))).sort();

      const q = String(search || '').trim().toLowerCase();
      const deptFilter = String(department || 'all').trim().toLowerCase();
      const statusFilter = String(status || 'all').trim();

      const filtered = base.filter((t) => {
        if (deptFilter && deptFilter !== 'all' && t.department.toLowerCase() !== deptFilter) {
          return false;
        }
        if (statusFilter && statusFilter !== 'all' && t.status !== statusFilter) {
          return false;
        }
        if (!q) return true;
        return (
          t.name.toLowerCase().includes(q) ||
          t.department.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          (t.leader_details?.full_name || '').toLowerCase().includes(q)
        );
      });

      const desc = String(sort || '').startsWith('-');
      const key = desc ? String(sort).slice(1) : String(sort || 'name');
      filtered.sort((a, b) => {
        let cmp = 0;
        if (key === 'member_count') {
          cmp = a.member_count - b.member_count;
        } else if (key === 'created_at' || key === 'department' || key === 'status' || key === 'name') {
          cmp = String(a[key] || '').localeCompare(String(b[key] || ''));
        } else {
          cmp = a.name.localeCompare(b.name);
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
        departments,
        results: filtered.slice(start, start + safePageSize),
      };
    },

    getTeam(teamId) {
      return enrichTeam(findTeamOrThrow(teamId));
    },

    createTeam(payload) {
      const data = validateTeamPayload(payload, { partial: false });
      const now = new Date().toISOString();
      const team = {
        id: state.nextTeamId++,
        organization: data.organization,
        name: data.name,
        slug: makeUniqueSlug(data.organization, data.name),
        description: data.description || '',
        avatar: data.avatar || '',
        department: data.department,
        leader: data.leader ?? null,
        status: data.status || 'active',
        created_at: now,
        updated_at: now,
      };
      state.teams.push(team);

      const memberIds = Array.isArray(data.member_ids) ? [...data.member_ids] : [];
      if (team.leader && !memberIds.includes(team.leader)) {
        memberIds.unshift(team.leader);
      }

      for (const empId of memberIds) {
        const exists = state.memberships.some(
          (m) => m.team === team.id && m.organization_membership === empId
        );
        if (exists) continue;
        state.memberships.push({
          id: state.nextMembershipId++,
          team: team.id,
          organization_membership: empId,
          role: empId === team.leader ? 'team_leader' : 'member',
          joined_at: todayIso(),
        });
      }

      recordActivity(
        team.id,
        'team_created',
        `Created team '${team.name}' in ${team.department}.`
      );
      save();
      return enrichTeam(team);
    },

    updateTeam(teamId, payload, { partial = false } = {}) {
      const existing = findTeamOrThrow(teamId);
      const data = validateTeamPayload(payload, { partial, existingTeam: existing });
      const previousLeader = existing.leader;

      Object.assign(existing, {
        ...(data.name !== undefined ? { name: data.name, slug: makeUniqueSlug(existing.organization, data.name, existing.id) } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.avatar !== undefined ? { avatar: data.avatar } : {}),
        ...(data.department !== undefined ? { department: data.department } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.leader !== undefined ? { leader: data.leader } : {}),
        updated_at: new Date().toISOString(),
      });

      if (data.leader !== undefined && data.leader !== previousLeader) {
        if (previousLeader) {
          const prevMem = state.memberships.find(
            (m) => m.team === existing.id && m.organization_membership === previousLeader && m.role === 'team_leader'
          );
          if (prevMem) prevMem.role = 'member';
        }
        if (existing.leader) {
          const leaderMem = state.memberships.find(
            (m) => m.team === existing.id && m.organization_membership === existing.leader
          );
          if (leaderMem) {
            leaderMem.role = 'team_leader';
          } else {
            state.memberships.push({
              id: state.nextMembershipId++,
              team: existing.id,
              organization_membership: existing.leader,
              role: 'team_leader',
              joined_at: todayIso(),
            });
          }
        }
      }

      recordActivity(
        existing.id,
        'team_updated',
        `Updated team '${existing.name}' details and settings.`
      );
      save();
      return enrichTeam(existing);
    },

    deleteTeam(teamId) {
      const existing = findTeamOrThrow(teamId);
      state.teams = state.teams.filter((t) => t.id !== existing.id);
      state.memberships = state.memberships.filter((m) => m.team !== existing.id);
      state.activities = state.activities.filter((a) => a.team !== existing.id);
      save();
    },

    listMembers(teamId, { search = '' } = {}) {
      const team = findTeamOrThrow(teamId);
      const q = String(search || '').trim().toLowerCase();
      const rows = state.memberships
        .filter((m) => m.team === team.id)
        .map(enrichMembership)
        .filter((m) => m.employee !== null)
        .filter((m) => {
          if (!q) return true;
          return (
            m.employee.full_name.toLowerCase().includes(q) ||
            m.employee.employee_id.toLowerCase().includes(q) ||
            m.employee.job_title.toLowerCase().includes(q) ||
            m.employee.department.toLowerCase().includes(q) ||
            m.role_label.toLowerCase().includes(q)
          );
        });
      return { count: rows.length, results: rows };
    },

    listAllOrganizationMemberships(orgId, { search = '', teamId = 'all' } = {}) {
      const org = validateOrgExists(orgId);
      const orgTeams = state.teams.filter((t) => t.organization === org.id);
      const teamIds = new Set(orgTeams.map((t) => t.id));
      const filterTeamNum = teamId && teamId !== 'all' ? Number(teamId) : null;
      const q = String(search || '').trim().toLowerCase();

      const rows = state.memberships
        .filter((m) => teamIds.has(m.team))
        .filter((m) => (!filterTeamNum ? true : m.team === filterTeamNum))
        .map(enrichMembership)
        .filter((m) => m.employee !== null)
        .filter((m) => {
          if (!q) return true;
          return (
            m.employee.full_name.toLowerCase().includes(q) ||
            m.employee.employee_id.toLowerCase().includes(q) ||
            m.team_name.toLowerCase().includes(q) ||
            m.role_label.toLowerCase().includes(q)
          );
        });

      return { count: rows.length, results: rows };
    },

    addMember(teamId, payload) {
      const team = findTeamOrThrow(teamId);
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
      if (emp.organization !== team.organization) {
        throw new ApiError(
          400,
          'Only employees from this organization can be assigned to this team.',
          { organization_membership: 'Cross-organization assignment is not allowed.' }
        );
      }
      if (
        state.memberships.some(
          (m) => m.team === team.id && m.organization_membership === emp.id
        )
      ) {
        throw new ApiError(400, 'This employee is already a member of this team.', {
          organization_membership: 'Duplicate membership is not allowed.',
        });
      }

      const role = String(payload.role || 'member').trim();
      if (!TEAM_MEMBER_ROLES.includes(role)) {
        throw new ApiError(400, 'Select a valid team member role.', { role: 'Invalid role.' });
      }

      const row = {
        id: state.nextMembershipId++,
        team: team.id,
        organization_membership: emp.id,
        role,
        joined_at: /^\d{4}-\d{2}-\d{2}$/.test(String(payload.joined_at || ''))
          ? payload.joined_at
          : todayIso(),
      };
      state.memberships.unshift(row);

      if (role === 'team_leader' && !team.leader) {
        team.leader = emp.id;
        team.updated_at = new Date().toISOString();
      }

      recordActivity(
        team.id,
        'member_added',
        `Added ${emp.full_name} (${emp.employee_id}) to ${team.name}.`
      );
      save();
      return enrichMembership(row);
    },

    updateMember(teamId, memberId, payload) {
      const team = findTeamOrThrow(teamId);
      const idNum = Number(memberId);
      const row = state.memberships.find((m) => m.team === team.id && m.id === idNum);
      if (!row) throw new ApiError(404, 'Team membership not found.');

      const emp = organizationsStore.getRawMembershipById(row.organization_membership);
      const nextRole =
        payload.role !== undefined ? String(payload.role).trim() : row.role;
      if (!TEAM_MEMBER_ROLES.includes(nextRole)) {
        throw new ApiError(400, 'Select a valid team member role.', { role: 'Invalid role.' });
      }

      const targetTeamId =
        payload.target_team !== undefined && payload.target_team !== null
          ? Number(payload.target_team)
          : team.id;

      if (targetTeamId !== team.id) {
        const targetTeam = findTeamOrThrow(targetTeamId);
        if (targetTeam.organization !== team.organization) {
          throw new ApiError(
            400,
            'Cannot transfer member to a team in another organization.',
            { target_team: 'Target team must belong to the same organization.' }
          );
        }
        if (
          state.memberships.some(
            (m) =>
              m.team === targetTeam.id &&
              m.organization_membership === row.organization_membership
          )
        ) {
          throw new ApiError(
            400,
            'This employee is already a member of the destination team.',
            { target_team: 'Duplicate membership in destination team.' }
          );
        }
        if (team.leader === row.organization_membership) {
          team.leader = null;
          team.updated_at = new Date().toISOString();
        }
        const oldName = team.name;
        row.team = targetTeam.id;
        row.role = nextRole;
        recordActivity(
          team.id,
          'member_transferred',
          `Transferred ${emp?.full_name || 'Member'} to ${targetTeam.name}.`
        );
        recordActivity(
          targetTeam.id,
          'member_added',
          `Transferred ${emp?.full_name || 'Member'} from ${oldName}.`
        );
      } else {
        row.role = nextRole;
        recordActivity(
          team.id,
          'member_role_updated',
          `Updated role for ${emp?.full_name || 'Member'} to ${TEAM_MEMBER_ROLE_LABELS[nextRole]}.`
        );
      }

      save();
      return enrichMembership(row);
    },

    removeMember(teamId, memberId) {
      const team = findTeamOrThrow(teamId);
      const idNum = Number(memberId);
      const row = state.memberships.find((m) => m.team === team.id && m.id === idNum);
      if (!row) throw new ApiError(404, 'Team membership not found.');

      const emp = organizationsStore.getRawMembershipById(row.organization_membership);
      if (team.leader === row.organization_membership) {
        team.leader = null;
        team.updated_at = new Date().toISOString();
      }
      state.memberships = state.memberships.filter((m) => m.id !== row.id);
      recordActivity(
        team.id,
        'member_removed',
        `Removed ${emp?.full_name || 'Member'} (${emp?.employee_id || ''}) from ${team.name}.`
      );
      save();
    },

    assignLeader(teamId, leaderId) {
      const team = findTeamOrThrow(teamId);
      const nextLeader = leaderId === null || leaderId === '' ? null : Number(leaderId);

      if (nextLeader !== null) {
        const emp = organizationsStore.getRawMembershipById(nextLeader);
        if (!emp) {
          throw new ApiError(400, 'Selected employee not found.', {
            leader: 'Employee does not exist.',
          });
        }
        if (emp.organization !== team.organization) {
          throw new ApiError(
            400,
            'Team leader must belong to the same organization.',
            { leader: 'Cross-organization leader assignment is not allowed.' }
          );
        }
      }

      const prevLeader = team.leader;
      team.leader = nextLeader;
      team.updated_at = new Date().toISOString();

      if (prevLeader && prevLeader !== nextLeader) {
        const prevRow = state.memberships.find(
          (m) => m.team === team.id && m.organization_membership === prevLeader && m.role === 'team_leader'
        );
        if (prevRow) prevRow.role = 'member';
      }

      if (nextLeader) {
        const existingRow = state.memberships.find(
          (m) => m.team === team.id && m.organization_membership === nextLeader
        );
        if (existingRow) {
          existingRow.role = 'team_leader';
        } else {
          state.memberships.push({
            id: state.nextMembershipId++,
            team: team.id,
            organization_membership: nextLeader,
            role: 'team_leader',
            joined_at: todayIso(),
          });
        }
        const emp = organizationsStore.getRawMembershipById(nextLeader);
        recordActivity(
          team.id,
          'leader_changed',
          `Assigned ${emp?.full_name || 'Member'} as Team Leader.`
        );
      } else {
        recordActivity(team.id, 'leader_changed', 'Cleared team leader assignment.');
      }

      save();
      return enrichTeam(team);
    },

    getStatistics(teamId) {
      const team = findTeamOrThrow(teamId);
      const members = state.memberships
        .filter((m) => m.team === team.id)
        .map(enrichMembership)
        .filter((m) => m.employee !== null);

      const roleCounts = new Map();
      for (const m of members) {
        roleCounts.set(m.role, (roleCounts.get(m.role) || 0) + 1);
      }

      const recentActivities = state.activities
        .filter((a) => a.team === team.id)
        .slice(0, 10)
        .map((a) => ({ ...a, team_name: team.name }));

      return {
        team_id: team.id,
        team_name: team.name,
        organization_id: team.organization,
        status: team.status,
        created_at: team.created_at,
        member_count: members.length,
        active_member_count: members.filter((m) => m.employee.status === 'active').length,
        assigned_projects_count:
          typeof projectCountProvider === 'function' ? projectCountProvider(team.id) : 0,
        roles: Array.from(roleCounts.entries())
          .map(([role, count]) => ({
            role,
            role_label: TEAM_MEMBER_ROLE_LABELS[role] || role,
            count,
          }))
          .sort((a, b) => b.count - a.count),
        recent_activities: recentActivities,
      };
    },

    getWorkload(teamId) {
      const team = findTeamOrThrow(teamId);
      const rawMembers = state.memberships
        .filter((m) => m.team === team.id)
        .map(enrichMembership)
        .filter((m) => m.employee !== null);

      const workloadMap =
        typeof taskWorkloadProvider === 'function' ? taskWorkloadProvider(team.id) : null;

      let totalAssigned = 0;
      let totalCompleted = 0;
      let totalPending = 0;
      let totalOverdue = 0;

      const members = rawMembers.map((m) => {
        const stats = workloadMap?.get(m.organization_membership) || {
          assigned_tasks: 0,
          completed_tasks: 0,
          pending_tasks: 0,
          overdue_tasks: 0,
        };
        totalAssigned += stats.assigned_tasks;
        totalCompleted += stats.completed_tasks;
        totalPending += stats.pending_tasks;
        totalOverdue += stats.overdue_tasks;
        const pct = stats.assigned_tasks
          ? Math.round((stats.completed_tasks / stats.assigned_tasks) * 100)
          : 0;
        return {
          membership_id: m.id,
          organization_membership: m.organization_membership,
          employee_id: m.employee.employee_id,
          full_name: m.employee.full_name,
          job_title: m.employee.job_title,
          role: m.role,
          role_label: m.role_label,
          ...stats,
          workload_percent: pct,
        };
      });

      const ready = Boolean(workloadMap);

      return {
        team_id: team.id,
        team_name: team.name,
        task_module_ready: ready,
        message: ready
          ? 'Live workload metrics calculated from assigned Phase 7 tasks.'
          : 'Task workload metrics will populate automatically once the Task Management module is connected.',
        summary: {
          assigned_tasks: totalAssigned,
          completed_tasks: totalCompleted,
          pending_tasks: totalPending,
          overdue_tasks: totalOverdue,
        },
        members,
      };
    },

    setProjectCountProvider(fn) {
      projectCountProvider = fn;
    },

    setTaskWorkloadProvider(fn) {
      taskWorkloadProvider = fn;
    },

    getRawTeamById(teamId) {
      const idNum = Number(teamId);
      const match = state.teams.find((t) => t.id === idNum);
      return match ? enrichTeam(match) : null;
    },

    getRawTeamsByOrganization(orgId) {
      const idNum = Number(orgId);
      return state.teams.filter((t) => t.organization === idNum).map(enrichTeam);
    },
  };
}
