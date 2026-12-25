import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DATA_FILE = path.resolve(__dirname, '..', 'data', 'organizations.store.json');

export const ORGANIZATION_ROLES = [
  'organization_admin',
  'project_manager',
  'team_leader',
  'employee',
];

export const ROLE_LABELS = {
  organization_admin: 'Organization Admin',
  project_manager: 'Project Manager',
  team_leader: 'Team Leader',
  employee: 'Employee',
};

export const MEMBERSHIP_STATUSES = ['active', 'on_leave', 'inactive'];

export const STATUS_LABELS = {
  active: 'Active',
  on_leave: 'On Leave',
  inactive: 'Inactive',
};

export const ORGANIZATION_STATUSES = ['active', 'inactive', 'suspended'];

export const ROLE_PERMISSIONS = {
  organization_admin: new Set([
    'organization.view',
    'organization.create',
    'organization.update',
    'organization.delete',
    'organization.details.manage',
    'organization.settings.manage',
    'workspace.settings.manage',
    'employee.view',
    'employee.create',
    'employee.update',
    'employee.delete',
    'employee.manage',
    'statistics.view',
    'team.view',
    'team.overview.view',
    'team.create',
    'team.update',
    'team.delete',
    'team.member_manage',
    'project.view',
    'project.overview.view',
    'project.create',
    'project.update',
    'project.delete',
    'project.member_manage',
    'task.view',
    'task.overview.view',
    'task.all.view',
    'task.create',
    'task.update',
    'task.delete',
    'task.templates.view',
    'task.comment',
    'task.attachment',
    'workflows.manage',
    'automations.manage',
    'chat.view',
    'chat.create',
    'chat.manage',
    'chat.message',
    'chat.attachment',
    'meeting_minutes.view',
    'decision_register.view',
    'calendar.all.view',
    'calendar.project.view',
    'calendar.org.view',
    'files.all.view',
    'reports.view',
    'analytics.view',
    'ai.project_insights',
    'integrations.manage',
    'whiteboard.view',
    'whiteboard.create',
    'whiteboard.share',
  ]),
  project_manager: new Set([
    'organization.view',
    'employee.view',
    'employee.create',
    'employee.update',
    'statistics.view',
    'team.view',
    'team.overview.view',
    'team.create',
    'team.update',
    'team.member_manage',
    'project.view',
    'project.overview.view',
    'project.create',
    'project.update',
    'project.member_manage',
    'task.view',
    'task.overview.view',
    'task.all.view',
    'task.create',
    'task.update',
    'task.templates.view',
    'task.comment',
    'task.attachment',
    'chat.view',
    'chat.create',
    'chat.manage',
    'chat.message',
    'chat.attachment',
    'meeting_minutes.view',
    'decision_register.view',
    'calendar.all.view',
    'calendar.project.view',
    'reports.view',
    'analytics.view',
    'ai.project_insights',
    'workspace.settings.manage',
    'whiteboard.view',
    'whiteboard.create',
    'whiteboard.share',
  ]),
  team_leader: new Set([
    'organization.view',
    'employee.view',
    'statistics.view',
    'team.view',
    'team.overview.view',
    'team.member_manage',
    'project.view',
    'project.overview.view',
    'project.member_manage',
    'task.view',
    'task.overview.view',
    'task.all.view',
    'task.create',
    'task.update',
    'task.templates.view',
    'task.comment',
    'task.attachment',
    'chat.view',
    'chat.create',
    'chat.message',
    'chat.attachment',
    'meeting_minutes.view',
    'decision_register.view',
    'calendar.all.view',
    'calendar.project.view',
    'reports.view',
    'analytics.view',
    'ai.project_insights',
    'whiteboard.view',
    'whiteboard.create',
    'whiteboard.share',
  ]),
  employee: new Set([
    'organization.view',
    'employee.view',
    'statistics.view',
    'team.view',
    'project.view',
    'task.view',
    'task.update',
    'task.comment',
    'task.attachment',
    'chat.view',
    'chat.create',
    'chat.message',
    'chat.attachment',
    'whiteboard.view',
    'whiteboard.create',
    'whiteboard.share',
  ]),
};

export function normalizePermissionRole(role) {
  const cleaned = String(role || '').trim().toLowerCase();
  if (cleaned === 'super_admin' || cleaned === 'organization_owner' || cleaned === 'organization_admin') {
    return 'organization_admin';
  }
  if (cleaned === 'manager' || cleaned === 'project_manager') {
    return 'project_manager';
  }
  if (cleaned === 'team_leader') {
    return 'team_leader';
  }
  return 'employee';
}

export function getPermissionsForRole(role) {
  const normalized = normalizePermissionRole(role);
  const perms = ROLE_PERMISSIONS[normalized] || ROLE_PERMISSIONS.employee;
  return Array.from(perms).sort();
}

export class ApiError extends Error {
  constructor(status, message, fields = null) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export function resolveRoleFromHeader(headerValue) {
  const cleaned = String(headerValue || '').trim();
  if (ORGANIZATION_ROLES.includes(cleaned)) {
    return cleaned;
  }
  return 'organization_admin';
}

export function assertPermission(role, permissionKey) {
  const perms = ROLE_PERMISSIONS[normalizePermissionRole(role)];
  if (!perms || !perms.has(permissionKey)) {
    throw new ApiError(
      403,
      `Role '${role}' does not have permission '${permissionKey}'.`
    );
  }
}

function slugify(input) {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'organization';
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());
}

function validateSafeUrl(value, allowRelative = false) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  if (allowRelative && trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return trimmed;
    }
  } catch {
    // Fall through to error
  }
  return null;
}

function buildSeedState() {
  const now = new Date().toISOString();
  return {
    nextOrgId: 2,
    nextMembershipId: 13,
    nextActivityId: 6,
    organizations: [
      {
        id: 1,
        name: 'TeamFlow Technologies',
        slug: 'teamflow-technologies',
        description:
          'Collaborative software engineering organization focused on reliable delivery workflows, clear project tracking, and cross-functional team execution.',
        logo: '',
        industry: 'Software & SaaS',
        company_size: '51-200',
        location: 'Hyderabad, India',
        email: 'operations@teamflow.local',
        phone: '+91 40 4800 2200',
        website: 'https://teamflow.example.com',
        address: 'Plot 14, Madhapur Tech Corridor, Hyderabad, Telangana 500081',
        timezone: 'Asia/Kolkata',
        date_format: 'YYYY-MM-DD',
        default_language: 'en',
        status: 'active',
        created_at: '2025-01-15T09:30:00.000Z',
        updated_at: now,
      },
    ],
    memberships: [
      { id: 1, organization: 1, employee_id: 'TF-1001', full_name: 'Alex Rivera', email: 'alex.rivera@teamflow.local', phone: '+91 98480 10001', job_title: 'Head of Operations', department: 'Leadership', role: 'organization_admin', joined_at: '2025-01-15', status: 'active' },
      { id: 2, organization: 1, employee_id: 'TF-1002', full_name: 'Priya Nair', email: 'priya.nair@teamflow.local', phone: '+91 98480 10002', job_title: 'Senior Frontend Engineer', department: 'Engineering', role: 'team_leader', joined_at: '2025-01-22', status: 'active' },
      { id: 3, organization: 1, employee_id: 'TF-1003', full_name: 'Marcus Chen', email: 'marcus.chen@teamflow.local', phone: '+91 98480 10003', job_title: 'Backend Architect', department: 'Engineering', role: 'team_leader', joined_at: '2025-02-03', status: 'active' },
      { id: 4, organization: 1, employee_id: 'TF-1004', full_name: 'Elena Brooks', email: 'elena.brooks@teamflow.local', phone: '+91 98480 10004', job_title: 'Lead Product Designer', department: 'Design', role: 'project_manager', joined_at: '2025-02-14', status: 'active' },
      { id: 5, organization: 1, employee_id: 'TF-1005', full_name: 'David Patel', email: 'david.patel@teamflow.local', phone: '+91 98480 10005', job_title: 'QA Automation Lead', department: 'Quality Assurance', role: 'employee', joined_at: '2025-03-01', status: 'active' },
      { id: 6, organization: 1, employee_id: 'TF-1006', full_name: 'Sofia Kim', email: 'sofia.kim@teamflow.local', phone: '+91 98480 10006', job_title: 'Platform Engineer', department: 'Engineering', role: 'employee', joined_at: '2025-03-19', status: 'active' },
      { id: 7, organization: 1, employee_id: 'TF-1007', full_name: 'Rohan Kulkarni', email: 'rohan.k@teamflow.local', phone: '+91 98480 10007', job_title: 'Technical Project Manager', department: 'Product', role: 'project_manager', joined_at: '2025-04-08', status: 'active' },
      { id: 8, organization: 1, employee_id: 'TF-1008', full_name: 'Maya Verma', email: 'maya.verma@teamflow.local', phone: '+91 98480 10008', job_title: 'People Operations Specialist', department: 'Human Resources', role: 'employee', joined_at: '2025-05-02', status: 'on_leave' },
      { id: 9, organization: 1, employee_id: 'TF-1009', full_name: 'Daniel Ortiz', email: 'daniel.ortiz@teamflow.local', phone: '+91 98480 10009', job_title: 'UX Researcher', department: 'Design', role: 'employee', joined_at: '2025-06-11', status: 'active' },
      { id: 10, organization: 1, employee_id: 'TF-1010', full_name: 'Ananya Reddy', email: 'ananya.r@teamflow.local', phone: '+91 98480 10010', job_title: 'Product Analyst', department: 'Product', role: 'employee', joined_at: '2025-07-18', status: 'active' },
      { id: 11, organization: 1, employee_id: 'TF-1011', full_name: 'Liam Carter', email: 'liam.carter@teamflow.local', phone: '+91 98480 10011', job_title: 'Site Reliability Engineer', department: 'Engineering', role: 'employee', joined_at: '2025-08-25', status: 'active' },
      { id: 12, organization: 1, employee_id: 'TF-1012', full_name: 'Kavya Rao', email: 'kavya.rao@teamflow.local', phone: '+91 98480 10012', job_title: 'Release Coordinator', department: 'Quality Assurance', role: 'employee', joined_at: '2025-10-06', status: 'inactive' },
    ],
    activities: [
      { id: 5, organization: 1, action: 'employee_added', description: 'Kavya Rao (TF-1012) joined Quality Assurance.', actor_name: 'Alex Rivera', created_at: '2026-12-22T11:15:00.000Z' },
      { id: 4, organization: 1, action: 'organization_updated', description: 'Updated organization timezone and date format preferences.', actor_name: 'Alex Rivera', created_at: '2026-12-20T15:40:00.000Z' },
      { id: 3, organization: 1, action: 'employee_updated', description: 'Promoted Priya Nair (TF-1002) to Team Leader.', actor_name: 'Alex Rivera', created_at: '2026-12-18T10:05:00.000Z' },
      { id: 2, organization: 1, action: 'employee_added', description: 'Liam Carter (TF-1011) joined Engineering.', actor_name: 'Rohan Kulkarni', created_at: '2026-12-14T09:20:00.000Z' },
      { id: 1, organization: 1, action: 'organization_created', description: "Organization 'TeamFlow Technologies' was created.", actor_name: 'Alex Rivera', created_at: '2025-01-15T09:30:00.000Z' },
    ],
  };
}

function enrichMembership(row) {
  return {
    ...row,
    role_label: ROLE_LABELS[row.role] || row.role,
    status_label: STATUS_LABELS[row.status] || row.status,
  };
}

export function createOrganizationsStore(filePath = DEFAULT_DATA_FILE, { persist = true } = {}) {
  let state;
  let teamCountProvider = null;
  let projectCountProvider = null;

  function load() {
    if (persist && fs.existsSync(filePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (parsed && Array.isArray(parsed.organizations)) {
          return parsed;
        }
      } catch {
        // Fallback to seed if corrupted
      }
    }
    const seeded = buildSeedState();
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

  function recordActivity(orgId, action, description, actorName = 'Alex Rivera') {
    state.activities.unshift({
      id: state.nextActivityId++,
      organization: orgId,
      action,
      description,
      actor_name: actorName,
      created_at: new Date().toISOString(),
    });
  }

  function makeUniqueSlug(name, excludeId = null) {
    const base = slugify(name);
    let candidate = base;
    let counter = 1;
    while (state.organizations.some((org) => org.id !== excludeId && org.slug === candidate)) {
      counter += 1;
      candidate = `${base}-${counter}`;
    }
    return candidate;
  }

  function validateOrgPayload(payload, { partial = false, excludeId = null } = {}) {
    const errors = {};
    const result = {};

    if (!partial || payload.name !== undefined) {
      const name = String(payload.name ?? '').trim();
      if (name.length < 2) errors.name = 'Organization name must be at least 2 characters.';
      else result.name = name;
    }

    if (!partial || payload.email !== undefined) {
      const email = String(payload.email ?? '').trim().toLowerCase();
      if (!isValidEmail(email)) errors.email = 'Enter a valid company email address.';
      else result.email = email;
    }

    if (payload.website !== undefined) {
      const website = validateSafeUrl(payload.website, false);
      if (website === null) errors.website = 'Website must start with http:// or https://.';
      else result.website = website;
    }

    if (payload.logo !== undefined) {
      const logo = validateSafeUrl(payload.logo, true);
      if (logo === null) errors.logo = 'Logo URL must start with http://, https://, or /.';
      else result.logo = logo;
    }

    if (payload.status !== undefined) {
      const st = String(payload.status).trim();
      if (!ORGANIZATION_STATUSES.includes(st)) errors.status = 'Invalid organization status.';
      else result.status = st;
    }

    const stringFields = [
      'description',
      'industry',
      'company_size',
      'location',
      'phone',
      'address',
      'timezone',
      'date_format',
      'default_language',
    ];
    for (const key of stringFields) {
      if (payload[key] !== undefined) {
        result[key] = String(payload[key] ?? '').trim();
      }
    }

    if (payload.slug !== undefined && String(payload.slug).trim()) {
      const requested = slugify(payload.slug);
      if (state.organizations.some((org) => org.id !== excludeId && org.slug === requested)) {
        errors.slug = 'An organization with this slug already exists.';
      } else {
        result.slug = requested;
      }
    }

    if (Object.keys(errors).length > 0) {
      throw new ApiError(400, 'Please fix the highlighted organization fields.', errors);
    }

    return result;
  }

  function validateEmployeePayload(orgId, payload, { partial = false, excludeId = null } = {}) {
    const errors = {};
    const result = {};

    if (!partial || payload.employee_id !== undefined) {
      const code = String(payload.employee_id ?? '').trim().toUpperCase();
      if (code.length < 2) {
        errors.employee_id = 'Employee ID must be at least 2 characters.';
      } else if (
        state.memberships.some(
          (m) => m.organization === orgId && m.id !== excludeId && m.employee_id.toUpperCase() === code
        )
      ) {
        errors.employee_id = 'An employee with this ID already exists in this organization.';
      } else {
        result.employee_id = code;
      }
    }

    if (!partial || payload.full_name !== undefined) {
      const fullName = String(payload.full_name ?? '').trim();
      if (fullName.length < 2) errors.full_name = 'Full name must be at least 2 characters.';
      else result.full_name = fullName;
    }

    if (!partial || payload.email !== undefined) {
      const email = String(payload.email ?? '').trim().toLowerCase();
      if (!isValidEmail(email)) {
        errors.email = 'Enter a valid email address.';
      } else if (
        state.memberships.some(
          (m) => m.organization === orgId && m.id !== excludeId && m.email.toLowerCase() === email
        )
      ) {
        errors.email = 'This email is already assigned to an employee in this organization.';
      } else {
        result.email = email;
      }
    }

    if (payload.phone !== undefined) {
      result.phone = String(payload.phone ?? '').trim();
    }

    if (!partial || payload.job_title !== undefined) {
      const title = String(payload.job_title ?? '').trim();
      if (!title) errors.job_title = 'Job title is required.';
      else result.job_title = title;
    }

    if (!partial || payload.department !== undefined) {
      const dept = String(payload.department ?? '').trim();
      if (!dept) errors.department = 'Department is required.';
      else result.department = dept;
    }

    if (!partial || payload.role !== undefined) {
      const role = String(payload.role ?? 'employee').trim();
      if (!ORGANIZATION_ROLES.includes(role)) errors.role = 'Select a valid organization role.';
      else result.role = role;
    }

    if (!partial || payload.joined_at !== undefined) {
      const dateStr = String(payload.joined_at ?? '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        errors.joined_at = 'Enter a valid joining date (YYYY-MM-DD).';
      } else {
        result.joined_at = dateStr;
      }
    }

    if (!partial || payload.status !== undefined) {
      const st = String(payload.status ?? 'active').trim();
      if (!MEMBERSHIP_STATUSES.includes(st)) errors.status = 'Select a valid status.';
      else result.status = st;
    }

    if (Object.keys(errors).length > 0) {
      throw new ApiError(400, 'Please fix the highlighted employee fields.', errors);
    }

    return result;
  }

  function findOrgOrThrow(orgId) {
    const idNum = Number(orgId);
    const org = state.organizations.find((o) => o.id === idNum);
    if (!org) throw new ApiError(404, 'Organization not found.');
    return org;
  }

  function findMembershipOrThrow(orgId, employeeIdentifier) {
    findOrgOrThrow(orgId);
    const idNum = Number(orgId);
    const raw = String(employeeIdentifier || '').trim();
    const match = state.memberships.find(
      (m) =>
        m.organization === idNum &&
        (String(m.id) === raw || m.employee_id.toUpperCase() === raw.toUpperCase())
    );
    if (!match) throw new ApiError(404, 'Employee not found in this organization.');
    return match;
  }

  state = load();

  return {
    listOrganizations({ search = '' } = {}) {
      const q = String(search || '').trim().toLowerCase();
      const results = state.organizations.filter((org) => {
        if (!q) return true;
        return (
          org.name.toLowerCase().includes(q) ||
          org.industry.toLowerCase().includes(q) ||
          org.email.toLowerCase().includes(q)
        );
      });
      return { count: results.length, results };
    },

    getOrganization(orgId) {
      return findOrgOrThrow(orgId);
    },

    createOrganization(payload) {
      const data = validateOrgPayload(payload, { partial: false });
      const now = new Date().toISOString();
      const org = {
        id: state.nextOrgId++,
        name: data.name,
        slug: data.slug || makeUniqueSlug(data.name),
        description: data.description || '',
        logo: data.logo || '',
        industry: data.industry || '',
        company_size: data.company_size || '1-10',
        location: data.location || '',
        email: data.email,
        phone: data.phone || '',
        website: data.website || '',
        address: data.address || '',
        timezone: data.timezone || 'UTC',
        date_format: data.date_format || 'YYYY-MM-DD',
        default_language: data.default_language || 'en',
        status: data.status || 'active',
        created_at: now,
        updated_at: now,
      };
      state.organizations.unshift(org);
      recordActivity(org.id, 'organization_created', `Organization '${org.name}' was created.`);
      save();
      return org;
    },

    updateOrganization(orgId, payload, { partial = false } = {}) {
      const org = findOrgOrThrow(orgId);
      const data = validateOrgPayload(payload, { partial, excludeId: org.id });
      Object.assign(org, data, {
        slug: data.slug || org.slug,
        updated_at: new Date().toISOString(),
      });
      recordActivity(org.id, 'organization_updated', `Updated '${org.name}' settings and profile.`);
      save();
      return org;
    },

    deleteOrganization(orgId) {
      const org = findOrgOrThrow(orgId);
      state.organizations = state.organizations.filter((o) => o.id !== org.id);
      state.memberships = state.memberships.filter((m) => m.organization !== org.id);
      state.activities = state.activities.filter((a) => a.organization !== org.id);
      save();
    },

    listEmployees(orgId, { search = '', department = 'all', role = 'all', sort = '-joined_at', page = 1, pageSize = 8 } = {}) {
      const org = findOrgOrThrow(orgId);
      const q = String(search || '').trim().toLowerCase();
      const deptFilter = String(department || 'all').trim().toLowerCase();
      const roleFilter = String(role || 'all').trim();

      const allOrgMembers = state.memberships.filter((m) => m.organization === org.id);
      const departments = Array.from(new Set(allOrgMembers.map((m) => m.department))).sort();

      let filtered = allOrgMembers.filter((m) => {
        if (deptFilter && deptFilter !== 'all' && m.department.toLowerCase() !== deptFilter) {
          return false;
        }
        if (roleFilter && roleFilter !== 'all' && m.role !== roleFilter) {
          return false;
        }
        if (!q) return true;
        return (
          m.employee_id.toLowerCase().includes(q) ||
          m.full_name.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q) ||
          m.job_title.toLowerCase().includes(q) ||
          m.department.toLowerCase().includes(q)
        );
      });

      const desc = String(sort || '').startsWith('-');
      const key = desc ? String(sort).slice(1) : String(sort || 'joined_at');
      const allowedSort = new Set(['employee_id', 'full_name', 'department', 'role', 'joined_at', 'status']);
      const field = allowedSort.has(key) ? key : 'joined_at';

      filtered.sort((a, b) => {
        const cmp = String(a[field] || '').localeCompare(String(b[field] || ''));
        return desc ? -cmp : cmp;
      });

      const safePageSize = Math.min(Math.max(Number(pageSize) || 8, 1), 50);
      const totalPages = Math.max(1, Math.ceil(filtered.length / safePageSize));
      const safePage = Math.min(Math.max(Number(page) || 1, 1), totalPages);
      const start = (safePage - 1) * safePageSize;
      const slice = filtered.slice(start, start + safePageSize).map(enrichMembership);

      return {
        count: filtered.length,
        page: safePage,
        page_size: safePageSize,
        total_pages: totalPages,
        departments,
        results: slice,
      };
    },

    getEmployee(orgId, employeeIdentifier) {
      return enrichMembership(findMembershipOrThrow(orgId, employeeIdentifier));
    },

    createEmployee(orgId, payload) {
      const org = findOrgOrThrow(orgId);
      const data = validateEmployeePayload(org.id, payload, { partial: false });
      const row = {
        id: state.nextMembershipId++,
        organization: org.id,
        ...data,
        phone: data.phone || '',
      };
      state.memberships.unshift(row);
      recordActivity(
        org.id,
        'employee_added',
        `${row.full_name} (${row.employee_id}) joined ${row.department}.`
      );
      save();
      return enrichMembership(row);
    },

    updateEmployee(orgId, employeeIdentifier, payload) {
      const existing = findMembershipOrThrow(orgId, employeeIdentifier);
      const data = validateEmployeePayload(existing.organization, payload, {
        partial: true,
        excludeId: existing.id,
      });
      Object.assign(existing, data);
      recordActivity(
        existing.organization,
        'employee_updated',
        `Updated profile for ${existing.full_name} (${existing.employee_id}).`
      );
      save();
      return enrichMembership(existing);
    },

    deleteEmployee(orgId, employeeIdentifier) {
      const existing = findMembershipOrThrow(orgId, employeeIdentifier);
      state.memberships = state.memberships.filter((m) => m.id !== existing.id);
      recordActivity(
        existing.organization,
        'employee_removed',
        `Removed ${existing.full_name} (${existing.employee_id}) from organization.`
      );
      save();
    },

    getStatistics(orgId) {
      const org = findOrgOrThrow(orgId);
      const members = state.memberships.filter((m) => m.organization === org.id);
      const activeMembers = members.filter((m) => m.status === 'active').length;

      const deptCounts = new Map();
      const roleCounts = new Map();
      for (const m of members) {
        deptCounts.set(m.department, (deptCounts.get(m.department) || 0) + 1);
        roleCounts.set(m.role, (roleCounts.get(m.role) || 0) + 1);
      }

      const recentActivities = state.activities
        .filter((a) => a.organization === org.id)
        .slice(0, 10);

      return {
        organization_id: org.id,
        organization_name: org.name,
        created_at: org.created_at,
        total_employees: members.length,
        active_members: activeMembers,
        total_teams: typeof teamCountProvider === 'function' ? teamCountProvider(org.id) : 0,
        total_projects: typeof projectCountProvider === 'function' ? projectCountProvider(org.id) : 0,
        departments: Array.from(deptCounts.entries())
          .map(([department, count]) => ({ department, count }))
          .sort((a, b) => a.department.localeCompare(b.department)),
        roles: Array.from(roleCounts.entries())
          .map(([role, count]) => ({ role, role_label: ROLE_LABELS[role] || role, count }))
          .sort((a, b) => b.count - a.count),
        recent_activities: recentActivities,
      };
    },

    setTeamCountProvider(fn) {
      teamCountProvider = fn;
    },

    setProjectCountProvider(fn) {
      projectCountProvider = fn;
    },

    getRawMembershipById(membershipId) {
      const idNum = Number(membershipId);
      const match = state.memberships.find((m) => m.id === idNum);
      return match ? enrichMembership(match) : null;
    },

    getRawMembersByOrganization(orgId) {
      const idNum = Number(orgId);
      return state.memberships.filter((m) => m.organization === idNum).map(enrichMembership);
    },
  };
}
