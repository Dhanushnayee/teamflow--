import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ApiError } from './organizationsStore.js';
import { generateReportFile, resolveSafeReportPath } from './analyticsExport.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_REPORTS_FILE = path.resolve(__dirname, '..', 'data', 'reports.store.json');
const DEFAULT_REPORTS_DIR = path.resolve(__dirname, '..', 'data', 'reports');

export const REPORT_TYPES = [
  { id: 'project_performance', label: 'Project Performance Report', sensitive: false },
  { id: 'task_completion', label: 'Task Completion Report', sensitive: false },
  { id: 'team_performance', label: 'Team Performance Report', sensitive: false },
  { id: 'employee_workload', label: 'Employee Workload Report', sensitive: true },
  { id: 'overdue_tasks', label: 'Overdue Task Report', sensitive: false },
  { id: 'time_tracking', label: 'Time Tracking Report', sensitive: true },
  { id: 'organization_summary', label: 'Organization Summary Report', sensitive: true },
];

const PRIVILEGED_ROLES = new Set(['organization_admin', 'project_manager', 'team_lead']);
const SENSITIVE_TYPES = new Set(REPORT_TYPES.filter((r) => r.sensitive).map((r) => r.id));
const ACTIVE_TASK_STATUSES = new Set(['backlog', 'todo', 'in_progress', 'in_review']);
const TASK_STATUS_LABELS = {
  backlog: 'Backlog',
  todo: 'Todo',
  in_progress: 'In Progress',
  in_review: 'In Review',
  done: 'Done',
  cancelled: 'Cancelled',
};
const TASK_PRIORITY_LABELS = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  critical: 'Critical',
};

export const ANALYTICS_FORMULAS = {
  task_completion_rate:
    'completed_tasks / (total_tasks - cancelled_tasks) * 100 (null when no non-cancelled tasks)',
  project_progress:
    'task completion % when non-cancelled tasks exist; falls back to milestone completion %; otherwise null',
  avg_completion_hours:
    'average (updated_at - created_at) in hours for completed tasks (proxy until dedicated completed_at field exists)',
  time_variance_hours:
    'sum(actual_hours) - sum(estimated_hours) strictly across tasks where BOTH values are recorded',
  on_time_rate:
    'completed_on_time / (completed_on_time + completed_late) * 100 for completed tasks with a due date',
  workload_status:
    'insufficient_data if assigned < min_sample_tasks; overloaded if active >= overload_active OR overdue >= overload_overdue; underutilized if active <= underutilized_active; otherwise balanced',
};

function safePct(numerator, denominator) {
  if (!denominator) return null;
  return Math.round((Number(numerator) / Number(denominator)) * 1000) / 10;
}

function round2(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return null;
  return Math.round(Number(value) * 100) / 100;
}

function toInt(value) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function toDateStr(iso) {
  if (!iso) return null;
  return String(iso).slice(0, 10);
}

function periodKey(iso, granularity) {
  const dStr = toDateStr(iso);
  if (!dStr) return null;
  if (granularity === 'daily') return dStr;
  if (granularity === 'monthly') return dStr.slice(0, 7);
  // weekly: Monday UTC
  const dt = new Date(`${dStr}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return dStr;
  const day = (dt.getUTCDay() + 6) % 7;
  dt.setUTCDate(dt.getUTCDate() - day);
  return dt.toISOString().slice(0, 10);
}

function isTaskOverdue(task, today) {
  return (
    Boolean(task.due_date) &&
    task.due_date < today &&
    task.status !== 'done' &&
    task.status !== 'cancelled'
  );
}

export function createAnalyticsStore(
  organizationsStore,
  teamsStore,
  projectsStore,
  tasksStore,
  calendarStore,
  notificationsStore,
  {
    filePath = DEFAULT_REPORTS_FILE,
    reportsDir = DEFAULT_REPORTS_DIR,
    persist = true,
  } = {}
) {
  let state = { nextReportId: 1, reports: [] };
  if (persist && fs.existsSync(filePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (parsed && Array.isArray(parsed.reports)) {
        state = {
          nextReportId: Number(parsed.nextReportId) || parsed.reports.length + 1,
          reports: parsed.reports,
        };
      }
    } catch {
      // Keep default empty report history
    }
  }

  function save() {
    if (!persist) return;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf8');
  }

  function resolveActor(actorId, requestedOrgId = null) {
    const orgs = organizationsStore.listOrganizations().results || [];
    const numericActorId = toInt(actorId);
    if (numericActorId) {
      const member = organizationsStore.getRawMembershipById(numericActorId);
      if (!member) {
        throw new ApiError(403, 'Actor membership not found.');
      }
      if (requestedOrgId && Number(member.organization) !== Number(requestedOrgId)) {
        throw new ApiError(403, 'Cross-organization analytics access is forbidden.');
      }
      return member;
    }

    const targetOrg = toInt(requestedOrgId) || orgs[0]?.id || null;
    const members = targetOrg
      ? organizationsStore.getRawMembersByOrganization(targetOrg)
      : [];
    const fallback = members[0];
    if (!fallback) {
      throw new ApiError(404, 'No organization members found.');
    }
    return fallback;
  }

  function parseFilters(params = {}, orgId) {
    const startDate = toDateStr(params.start_date || params.start);
    const endDate = toDateStr(params.end_date || params.end);
    const granRaw = String(params.granularity || 'weekly').toLowerCase();
    const granularity = ['daily', 'weekly', 'monthly'].includes(granRaw) ? granRaw : 'weekly';
    return {
      organization: Number(orgId),
      start_date: startDate,
      end_date: endDate,
      team_id: toInt(params.team || params.team_id),
      project_id: toInt(params.project || params.project_id),
      employee_id: toInt(params.employee || params.employee_id || params.assignee),
      status: params.status && params.status !== 'all' ? String(params.status) : null,
      priority: params.priority && params.priority !== 'all' ? String(params.priority) : null,
      granularity,
    };
  }

  function inDateRange(iso, f) {
    if (!f.start_date && !f.end_date) return true;
    const dStr = toDateStr(iso);
    if (!dStr) return false;
    if (f.start_date && dStr < f.start_date) return false;
    if (f.end_date && dStr > f.end_date) return false;
    return true;
  }

  function getFilteredTasks(f) {
    const all = tasksStore.listTasks({ organization: f.organization, pageSize: 2000 }).results || [];
    return all.filter((t) => {
      if (f.team_id && Number(t.team) !== f.team_id) return false;
      if (f.project_id && Number(t.project) !== f.project_id) return false;
      if (f.employee_id && Number(t.assignee) !== f.employee_id) return false;
      if (f.status && t.status !== f.status) return false;
      if (f.priority && t.priority !== f.priority) return false;
      if (!inDateRange(t.created_at, f)) return false;
      return true;
    });
  }

  function getFilteredProjects(f) {
    const all = (projectsStore.getRawProjectsByOrganization(f.organization) || []).filter(
      (p) => !p.archived
    );
    return all.filter((p) => {
      if (f.team_id && Number(p.team) !== f.team_id) return false;
      if (f.project_id && Number(p.id) !== f.project_id) return false;
      if (f.priority && p.priority !== f.priority) return false;
      if (!inDateRange(p.created_at, f)) return false;
      return true;
    });
  }

  function getOverview(params = {}, actorId = null) {
    const actor = resolveActor(actorId, params.organization || params.organization_id);
    const f = parseFilters(params, actor.organization);
    const today = new Date().toISOString().slice(0, 10);

    const orgs = organizationsStore.listOrganizations().results || [];
    const members = organizationsStore.getRawMembersByOrganization(f.organization) || [];
    const teams = teamsStore.getRawTeamsByOrganization(f.organization) || [];
    const projects = getFilteredProjects(f);
    const tasks = getFilteredTasks(f);

    const activeProjects = projects.filter((p) => p.status === 'active').length;
    const completedProjects = projects.filter((p) => p.status === 'completed').length;
    const onHoldProjects = projects.filter((p) => p.status === 'on_hold').length;
    const delayedProjects = projects.filter(
      (p) =>
        p.end_date &&
        p.end_date < today &&
        p.status !== 'completed' &&
        p.status !== 'cancelled'
    ).length;

    const completedTasks = tasks.filter((t) => t.status === 'done').length;
    const cancelledTasks = tasks.filter((t) => t.status === 'cancelled').length;
    const pendingTasks = tasks.filter((t) => ACTIVE_TASK_STATUSES.has(t.status)).length;
    const overdueTasks = tasks.filter((t) => isTaskOverdue(t, today)).length;
    const effectiveTotal = tasks.length - cancelledTasks;

    return {
      organization_id: f.organization,
      filters: f,
      totals: {
        total_organizations: orgs.filter((o) => o.id === f.organization).length || 1,
        total_employees: members.length,
        total_teams: teams.length,
        total_projects: projects.length,
        active_projects: activeProjects,
        completed_projects: completedProjects,
        on_hold_projects: onHoldProjects,
        delayed_projects: delayedProjects,
        total_tasks: tasks.length,
        completed_tasks: completedTasks,
        pending_tasks: pendingTasks,
        overdue_tasks: overdueTasks,
        avg_task_completion_rate: safePct(completedTasks, effectiveTotal),
      },
      formulas: {
        avg_task_completion_rate: ANALYTICS_FORMULAS.task_completion_rate,
      },
    };
  }

  function getProjectAnalytics(params = {}, actorId = null) {
    const actor = resolveActor(actorId, params.organization || params.organization_id);
    const f = parseFilters(params, actor.organization);
    const today = new Date().toISOString().slice(0, 10);

    const projects = getFilteredProjects(f);
    const allTasks = getFilteredTasks({ ...f, project_id: null });
    const statusMap = {};
    const priorityMap = {};
    let onTrack = 0;
    let atRisk = 0;
    let delayedCount = 0;
    const trendMap = {};

    const items = projects.map((p) => {
      statusMap[p.status] = (statusMap[p.status] || 0) + 1;
      priorityMap[p.priority] = (priorityMap[p.priority] || 0) + 1;

      const pTasks = allTasks.filter((t) => Number(t.project) === Number(p.id));
      const completedTasks = pTasks.filter((t) => t.status === 'done').length;
      const cancelledTasks = pTasks.filter((t) => t.status === 'cancelled').length;
      const overdueTasks = pTasks.filter((t) => isTaskOverdue(t, today)).length;
      const effTasks = pTasks.length - cancelledTasks;

      let milestones = [];
      try {
        milestones = projectsStore.listMilestones(p.id).results || [];
      } catch {
        milestones = [];
      }
      const msCompleted = milestones.filter((m) => m.status === 'completed').length;
      const msDelayed = milestones.filter((m) => m.status === 'delayed').length;
      const msPct = safePct(msCompleted, milestones.length);

      let progressPct = null;
      let progressSource = 'insufficient_data';
      if (effTasks > 0) {
        progressPct = safePct(completedTasks, effTasks);
        progressSource = 'tasks';
      } else if (milestones.length > 0) {
        progressPct = msPct;
        progressSource = 'milestones';
      }

      const durationDays =
        p.start_date && p.end_date && p.end_date >= p.start_date
          ? Math.round(
              (new Date(`${p.end_date}T00:00:00Z`) - new Date(`${p.start_date}T00:00:00Z`)) /
                86400000
            )
          : null;

      const isDelayed =
        Boolean(p.end_date) &&
        p.end_date < today &&
        p.status !== 'completed' &&
        p.status !== 'cancelled';

      let deadlineStatus = 'on_track';
      if (p.status === 'completed') {
        deadlineStatus = 'completed';
        onTrack += 1;
        const mKey = periodKey(p.updated_at || p.created_at, 'monthly');
        if (mKey) trendMap[mKey] = (trendMap[mKey] || 0) + 1;
      } else if (isDelayed || msDelayed > 0) {
        deadlineStatus = 'delayed';
        delayedCount += 1;
      } else if (overdueTasks > 0) {
        deadlineStatus = 'at_risk';
        atRisk += 1;
      } else {
        onTrack += 1;
      }

      const team = p.team ? teamsStore.getRawTeamById(p.team) : null;
      const manager = p.manager ? organizationsStore.getRawMembershipById(p.manager) : null;

      return {
        id: p.id,
        name: p.name,
        project_key: p.project_key,
        status: p.status,
        priority: p.priority,
        team_name: team?.name || null,
        manager_name: manager?.full_name || null,
        start_date: p.start_date || null,
        end_date: p.end_date || null,
        duration_days: durationDays,
        total_tasks: pTasks.length,
        completed_tasks: completedTasks,
        overdue_tasks: overdueTasks,
        milestones_total: milestones.length,
        milestones_completed: msCompleted,
        milestones_delayed: msDelayed,
        milestone_completion_pct: msPct,
        progress_percent: progressPct,
        progress_source: progressSource,
        deadline_status: deadlineStatus,
      };
    });

    return {
      summary: {
        total_projects: items.length,
        active_projects: statusMap.active || 0,
        completed_projects: statusMap.completed || 0,
        on_hold_projects: statusMap.on_hold || 0,
        planning_projects: statusMap.planning || 0,
        delayed_projects: delayedCount,
      },
      status_distribution: Object.entries(statusMap).map(([status, count]) => ({
        status,
        count,
      })),
      priority_distribution: Object.entries(priorityMap).map(([priority, count]) => ({
        priority,
        count,
      })),
      deadline_performance: [
        { bucket: 'On Track / Completed', count: onTrack },
        { bucket: 'At Risk', count: atRisk },
        { bucket: 'Delayed', count: delayedCount },
      ],
      completion_trends: Object.entries(trendMap)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([period, completed]) => ({ period, completed })),
      projects: items,
      formulas: {
        project_progress: ANALYTICS_FORMULAS.project_progress,
      },
    };
  }

  function getTaskAnalytics(params = {}, actorId = null) {
    const actor = resolveActor(actorId, params.organization || params.organization_id);
    const f = parseFilters(params, actor.organization);
    const today = new Date().toISOString().slice(0, 10);
    const tasks = getFilteredTasks(f);

    const statusCounts = {
      backlog: 0,
      todo: 0,
      in_progress: 0,
      in_review: 0,
      done: 0,
      cancelled: 0,
    };
    const priorityCounts = { low: 0, medium: 0, high: 0, critical: 0 };

    let overdueCount = 0;
    let estSum = 0;
    let estCount = 0;
    let actSum = 0;
    let actCount = 0;
    let durSumHours = 0;
    let durCount = 0;
    const trendMap = {};

    for (const t of tasks) {
      if (statusCounts[t.status] !== undefined) statusCounts[t.status] += 1;
      if (priorityCounts[t.priority] !== undefined) priorityCounts[t.priority] += 1;
      if (isTaskOverdue(t, today)) {
        overdueCount += 1;
        const ok = periodKey(t.due_date, f.granularity);
        if (ok) {
          trendMap[ok] = trendMap[ok] || { period: ok, created: 0, completed: 0, overdue: 0 };
          trendMap[ok].overdue += 1;
        }
      }
      if (t.estimated_hours !== null && t.estimated_hours !== undefined && t.estimated_hours !== '') {
        estSum += Number(t.estimated_hours);
        estCount += 1;
      }
      if (t.actual_hours !== null && t.actual_hours !== undefined && t.actual_hours !== '') {
        actSum += Number(t.actual_hours);
        actCount += 1;
      }
      const ck = periodKey(t.created_at, f.granularity);
      if (ck) {
        trendMap[ck] = trendMap[ck] || { period: ck, created: 0, completed: 0, overdue: 0 };
        trendMap[ck].created += 1;
      }
      if (t.status === 'done') {
        const uk = periodKey(t.updated_at || t.created_at, f.granularity);
        if (uk) {
          trendMap[uk] = trendMap[uk] || { period: uk, created: 0, completed: 0, overdue: 0 };
          trendMap[uk].completed += 1;
        }
        const cMs = new Date(t.created_at).getTime();
        const uMs = new Date(t.updated_at || t.created_at).getTime();
        if (Number.isFinite(cMs) && Number.isFinite(uMs) && uMs >= cMs) {
          durSumHours += (uMs - cMs) / 3600000;
          durCount += 1;
        }
      }
    }

    const effectiveTotal = tasks.length - statusCounts.cancelled;
    const completionTrends = Object.keys(trendMap)
      .sort()
      .map((k) => trendMap[k]);

    const overdueRows = tasks
      .filter((t) => isTaskOverdue(t, today))
      .map((t) => ({
        id: t.id,
        task_key: t.task_key,
        title: t.title,
        project_id: t.project,
        project_name: t.project_details?.name || '',
        assignee_name: t.assignee_details?.full_name || 'Unassigned',
        priority: t.priority,
        due_date: t.due_date,
      }));

    return {
      summary: {
        total_tasks: tasks.length,
        backlog_tasks: statusCounts.backlog,
        todo_tasks: statusCounts.todo,
        in_progress_tasks: statusCounts.in_progress,
        in_review_tasks: statusCounts.in_review,
        completed_tasks: statusCounts.done,
        cancelled_tasks: statusCounts.cancelled,
        overdue_tasks: overdueCount,
        completion_rate: safePct(statusCounts.done, effectiveTotal),
        avg_completion_hours: durCount ? round2(durSumHours / durCount) : null,
        total_estimated_hours: estCount ? round2(estSum) : null,
        avg_estimated_hours: estCount ? round2(estSum / estCount) : null,
        total_actual_hours: actCount ? round2(actSum) : null,
        avg_actual_hours: actCount ? round2(actSum / actCount) : null,
      },
      status_distribution: Object.entries(statusCounts).map(([status, count]) => ({
        status,
        label: TASK_STATUS_LABELS[status] || status,
        count,
      })),
      priority_distribution: Object.entries(priorityCounts).map(([priority, count]) => ({
        priority,
        label: TASK_PRIORITY_LABELS[priority] || priority,
        count,
      })),
      completion_trends: completionTrends,
      overdue_tasks: overdueRows,
      granularity: f.granularity,
      formulas: {
        completion_rate: ANALYTICS_FORMULAS.task_completion_rate,
        avg_completion_hours: ANALYTICS_FORMULAS.avg_completion_hours,
      },
    };
  }

  function getTeamAnalytics(params = {}, actorId = null) {
    const actor = resolveActor(actorId, params.organization || params.organization_id);
    const f = parseFilters(params, actor.organization);
    const today = new Date().toISOString().slice(0, 10);

    let teams = teamsStore.getRawTeamsByOrganization(f.organization) || [];
    if (f.team_id) teams = teams.filter((t) => Number(t.id) === f.team_id);
    const tasks = getFilteredTasks({ ...f, team_id: null });
    const actsRes = notificationsStore.buildActivityFeed(
      { organization: f.organization, category: 'TEAM' },
      actor.id
    );
    const teamActs = actsRes?.results || [];

    const items = teams.map((team) => {
      let memberCount = 0;
      try {
        memberCount = (teamsStore.listMembers(team.id).results || []).length;
      } catch {
        memberCount = 0;
      }
      const tTasks = tasks.filter((t) => Number(t.team) === Number(team.id));
      const completed = tTasks.filter((t) => t.status === 'done').length;
      const cancelled = tTasks.filter((t) => t.status === 'cancelled').length;
      const active = tTasks.filter((t) => ACTIVE_TASK_STATUSES.has(t.status)).length;
      const overdue = tTasks.filter((t) => isTaskOverdue(t, today)).length;
      const eff = tTasks.length - cancelled;
      const leader = team.leader ? organizationsStore.getRawMembershipById(team.leader) : null;
      const activityCount = teamActs.filter(
        (a) => String(a.related_object_id) === String(team.id)
      ).length;

      let durSum = 0;
      let durN = 0;
      for (const t of tTasks) {
        if (t.status === 'done') {
          const c = new Date(t.created_at).getTime();
          const u = new Date(t.updated_at || t.created_at).getTime();
          if (Number.isFinite(c) && Number.isFinite(u) && u >= c) {
            durSum += (u - c) / 3600000;
            durN += 1;
          }
        }
      }

      return {
        id: team.id,
        name: team.name,
        department: team.department || 'General',
        leader_name: leader?.full_name || null,
        member_count: memberCount,
        tasks_assigned: tTasks.length,
        tasks_active: active,
        tasks_completed: completed,
        tasks_overdue: overdue,
        completion_rate: safePct(completed, eff),
        avg_completion_hours: durN ? round2(durSum / durN) : null,
        tasks_per_member: memberCount ? round2(active / memberCount) : null,
        excessive_pending: memberCount > 0 ? active / memberCount >= 5 : active >= 8,
        activity_count: activityCount,
      };
    });

    return {
      teams: items,
      formulas: {
        completion_rate: ANALYTICS_FORMULAS.task_completion_rate,
        tasks_per_member: 'tasks_active / member_count (no fabricated productivity score)',
      },
    };
  }

  function getEmployeeAnalytics(params = {}, actorId = null, employeeId = null) {
    const actor = resolveActor(actorId, params.organization || params.organization_id);
    const f = parseFilters(params, actor.organization);
    const today = new Date().toISOString().slice(0, 10);

    const overloadActive = toInt(params.overload_active) ?? 8;
    const overloadOverdue = toInt(params.overload_overdue) ?? 2;
    const underutilizedActive =
      params.underutilized_active !== undefined && params.underutilized_active !== ''
        ? Math.max(0, Number(params.underutilized_active))
        : 1;
    const minSampleTasks = toInt(params.min_sample_tasks) ?? 2;

    let members = organizationsStore.getRawMembersByOrganization(f.organization) || [];
    const targetEmp = employeeId ? toInt(employeeId) : f.employee_id;
    if (targetEmp) {
      members = members.filter((m) => Number(m.id) === targetEmp);
    }

    const tasks = getFilteredTasks({ ...f, employee_id: null });

    const items = members.map((m) => {
      const mTasks = tasks.filter((t) => Number(t.assignee) === Number(m.id));
      const completed = mTasks.filter((t) => t.status === 'done').length;
      const cancelled = mTasks.filter((t) => t.status === 'cancelled').length;
      const active = mTasks.filter((t) => ACTIVE_TASK_STATUSES.has(t.status)).length;
      const overdue = mTasks.filter((t) => isTaskOverdue(t, today)).length;
      const highPriorityActive = mTasks.filter(
        (t) =>
          ACTIVE_TASK_STATUSES.has(t.status) &&
          (t.priority === 'high' || t.priority === 'critical')
      ).length;
      const eff = mTasks.length - cancelled;

      let estSum = 0;
      let estN = 0;
      let actSum = 0;
      let actN = 0;
      let durSum = 0;
      let durN = 0;
      for (const t of mTasks) {
        if (t.estimated_hours !== null && t.estimated_hours !== undefined && t.estimated_hours !== '') {
          estSum += Number(t.estimated_hours);
          estN += 1;
        }
        if (t.actual_hours !== null && t.actual_hours !== undefined && t.actual_hours !== '') {
          actSum += Number(t.actual_hours);
          actN += 1;
        }
        if (t.status === 'done') {
          const c = new Date(t.created_at).getTime();
          const u = new Date(t.updated_at || t.created_at).getTime();
          if (Number.isFinite(c) && Number.isFinite(u) && u >= c) {
            durSum += (u - c) / 3600000;
            durN += 1;
          }
        }
      }

      let workloadStatus = 'balanced';
      if (mTasks.length < minSampleTasks) {
        workloadStatus = 'insufficient_data';
      } else if (active >= overloadActive || overdue >= overloadOverdue) {
        workloadStatus = 'overloaded';
      } else if (active <= underutilizedActive) {
        workloadStatus = 'underutilized';
      }

      return {
        id: m.id,
        full_name: m.full_name,
        email: m.email,
        job_title: m.job_title,
        department: m.department,
        role: m.role,
        assigned_tasks: mTasks.length,
        completed_tasks: completed,
        pending_tasks: active,
        overdue_tasks: overdue,
        high_priority_active: highPriorityActive,
        completion_rate: safePct(completed, eff),
        avg_completion_hours: durN ? round2(durSum / durN) : null,
        estimated_hours: estN ? round2(estSum) : null,
        actual_hours: actN ? round2(actSum) : null,
        workload_status: workloadStatus,
      };
    });

    const projectWorkloadMap = {};
    for (const t of tasks) {
      if (!ACTIVE_TASK_STATUSES.has(t.status)) continue;
      const pName = t.project_details?.name || `Project #${t.project}`;
      projectWorkloadMap[pName] = (projectWorkloadMap[pName] || 0) + 1;
    }

    return {
      employees: items,
      project_workload: Object.entries(projectWorkloadMap).map(([project, active_tasks]) => ({
        project,
        active_tasks,
      })),
      thresholds: {
        overload_active: overloadActive,
        overload_overdue: overloadOverdue,
        underutilized_active: underutilizedActive,
        min_sample_tasks: minSampleTasks,
      },
      formulas: {
        completion_rate: ANALYTICS_FORMULAS.task_completion_rate,
        workload_status: ANALYTICS_FORMULAS.workload_status,
      },
    };
  }

  function getTimeAndDeadlineAnalytics(params = {}, actorId = null) {
    const actor = resolveActor(actorId, params.organization || params.organization_id);
    const f = parseFilters(params, actor.organization);
    const today = new Date().toISOString().slice(0, 10);
    const tasks = getFilteredTasks(f);

    let estTotal = 0;
    let estCount = 0;
    let actTotal = 0;
    let actCount = 0;
    let bothEst = 0;
    let bothAct = 0;
    let bothCount = 0;
    let completedOnTime = 0;
    let completedLate = 0;
    let currentlyOverdue = 0;
    let delayDaysSum = 0;
    let delayCount = 0;

    const projectComparison = {};
    const trendMap = {};

    for (const t of tasks) {
      const hasEst =
        t.estimated_hours !== null && t.estimated_hours !== undefined && t.estimated_hours !== '';
      const hasAct =
        t.actual_hours !== null && t.actual_hours !== undefined && t.actual_hours !== '';
      if (hasEst) {
        estTotal += Number(t.estimated_hours);
        estCount += 1;
      }
      if (hasAct) {
        actTotal += Number(t.actual_hours);
        actCount += 1;
      }
      if (hasEst && hasAct) {
        bothEst += Number(t.estimated_hours);
        bothAct += Number(t.actual_hours);
        bothCount += 1;
        const pName = t.project_details?.project_key || `P${t.project}`;
        projectComparison[pName] = projectComparison[pName] || {
          label: pName,
          estimated_hours: 0,
          actual_hours: 0,
        };
        projectComparison[pName].estimated_hours += Number(t.estimated_hours);
        projectComparison[pName].actual_hours += Number(t.actual_hours);
      }

      const pk = periodKey(t.updated_at || t.created_at, f.granularity);
      if (pk && (hasEst || hasAct)) {
        trendMap[pk] = trendMap[pk] || {
          period: pk,
          estimated_hours: 0,
          actual_hours: 0,
        };
        if (hasEst) trendMap[pk].estimated_hours += Number(t.estimated_hours);
        if (hasAct) trendMap[pk].actual_hours += Number(t.actual_hours);
      }

      if (t.status === 'done' && t.due_date) {
        const doneDate = toDateStr(t.updated_at || t.created_at);
        if (doneDate && doneDate <= t.due_date) {
          completedOnTime += 1;
        } else if (doneDate && doneDate > t.due_date) {
          completedLate += 1;
          const diffDays =
            (new Date(`${doneDate}T00:00:00Z`) - new Date(`${t.due_date}T00:00:00Z`)) /
            86400000;
          delayDaysSum += Math.max(0, diffDays);
          delayCount += 1;
        }
      } else if (isTaskOverdue(t, today)) {
        currentlyOverdue += 1;
        const diffDays =
          (new Date(`${today}T00:00:00Z`) - new Date(`${t.due_date}T00:00:00Z`)) / 86400000;
        delayDaysSum += Math.max(0, diffDays);
        delayCount += 1;
      }
    }

    return {
      summary: {
        estimated_hours: estCount ? round2(estTotal) : null,
        actual_hours: actCount ? round2(actTotal) : null,
        tasks_with_both_hours: bothCount,
        time_variance_hours: bothCount ? round2(bothAct - bothEst) : null,
        completed_on_time: completedOnTime,
        completed_late: completedLate,
        currently_overdue: currentlyOverdue,
        avg_delay_days: delayCount ? round2(delayDaysSum / delayCount) : null,
        on_time_rate: safePct(completedOnTime, completedOnTime + completedLate),
      },
      by_project: Object.values(projectComparison).map((row) => ({
        ...row,
        estimated_hours: round2(row.estimated_hours),
        actual_hours: round2(row.actual_hours),
      })),
      trends: Object.keys(trendMap)
        .sort()
        .map((k) => ({
          period: k,
          estimated_hours: round2(trendMap[k].estimated_hours),
          actual_hours: round2(trendMap[k].actual_hours),
        })),
      deadline_breakdown: [
        { bucket: 'On Time', count: completedOnTime },
        { bucket: 'Completed Late', count: completedLate },
        { bucket: 'Currently Overdue', count: currentlyOverdue },
      ],
      formulas: {
        time_variance_hours: ANALYTICS_FORMULAS.time_variance_hours,
        on_time_rate: ANALYTICS_FORMULAS.on_time_rate,
      },
    };
  }

  function getActivityAnalytics(params = {}, actorId = null) {
    const actor = resolveActor(actorId, params.organization || params.organization_id);
    const res = notificationsStore.buildActivityFeed(
      {
        organization: actor.organization,
        category: params.category || undefined,
        user_id: params.employee || params.employee_id || params.user_id || undefined,
        project_id: params.project || params.project_id || undefined,
        team_id: params.team || params.team_id || undefined,
        start: params.start_date || params.start || undefined,
        end: params.end_date || params.end || undefined,
      },
      actor.id
    );
    const search = String(params.search || '').trim().toLowerCase();
    const raw = res?.results || [];
    const filtered = search
      ? raw.filter(
          (i) =>
            String(i.description || '').toLowerCase().includes(search) ||
            String(i.actor_name || '').toLowerCase().includes(search) ||
            String(i.action || '').toLowerCase().includes(search)
        )
      : raw;

    return {
      count: filtered.length,
      results: filtered,
      categories: raw.reduce((acc, item) => {
        const c = item.category || 'SYSTEM';
        acc[c] = (acc[c] || 0) + 1;
        return acc;
      }, {}),
    };
  }

  function buildReportDataset(reportType, orgId, filters, actorId) {
    if (reportType === 'project_performance') {
      const data = getProjectAnalytics({ ...filters, organization: orgId }, actorId);
      return {
        columns: [
          { key: 'project_key', label: 'Key' },
          { key: 'name', label: 'Project' },
          { key: 'status', label: 'Status' },
          { key: 'priority', label: 'Priority' },
          { key: 'total_tasks', label: 'Tasks' },
          { key: 'completed_tasks', label: 'Completed' },
          { key: 'overdue_tasks', label: 'Overdue' },
          { key: 'progress_percent', label: 'Progress %' },
          { key: 'deadline_status', label: 'Deadline' },
        ],
        rows: data.projects,
        summary: data.summary,
      };
    }
    if (reportType === 'team_performance') {
      const data = getTeamAnalytics({ ...filters, organization: orgId }, actorId);
      return {
        columns: [
          { key: 'name', label: 'Team' },
          { key: 'department', label: 'Department' },
          { key: 'member_count', label: 'Members' },
          { key: 'tasks_assigned', label: 'Assigned' },
          { key: 'tasks_active', label: 'Active' },
          { key: 'tasks_completed', label: 'Completed' },
          { key: 'tasks_overdue', label: 'Overdue' },
          { key: 'completion_rate', label: 'Completion %' },
        ],
        rows: data.teams,
        summary: { team_count: data.teams.length },
      };
    }
    if (reportType === 'employee_workload') {
      const data = getEmployeeAnalytics({ ...filters, organization: orgId }, actorId);
      return {
        columns: [
          { key: 'full_name', label: 'Employee' },
          { key: 'department', label: 'Department' },
          { key: 'assigned_tasks', label: 'Assigned' },
          { key: 'pending_tasks', label: 'Pending' },
          { key: 'completed_tasks', label: 'Completed' },
          { key: 'overdue_tasks', label: 'Overdue' },
          { key: 'completion_rate', label: 'Completion %' },
          { key: 'workload_status', label: 'Status' },
        ],
        rows: data.employees,
        summary: { employee_count: data.employees.length },
      };
    }
    if (reportType === 'organization_summary') {
      const data = getOverview({ ...filters, organization: orgId }, actorId);
      return {
        columns: [
          { key: 'metric', label: 'Metric' },
          { key: 'value', label: 'Value' },
        ],
        rows: Object.entries(data.totals).map(([k, v]) => ({
          metric: k.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase()),
          value: v === null ? 'N/A' : v,
        })),
        summary: data.totals,
      };
    }

    // task_completion, overdue_tasks, time_tracking
    const f = parseFilters(filters, orgId);
    const today = new Date().toISOString().slice(0, 10);
    let tasks = getFilteredTasks(f);
    if (reportType === 'task_completion') {
      tasks = tasks.filter((t) => t.status === 'done');
    } else if (reportType === 'overdue_tasks') {
      tasks = tasks.filter((t) => isTaskOverdue(t, today));
    }
    const rows = tasks.map((t) => ({
      task_key: t.task_key,
      title: t.title,
      project: t.project_details?.name || '',
      assignee: t.assignee_details?.full_name || 'Unassigned',
      status: TASK_STATUS_LABELS[t.status] || t.status,
      priority: TASK_PRIORITY_LABELS[t.priority] || t.priority,
      due_date: t.due_date || '',
      estimated_hours: t.estimated_hours ?? '',
      actual_hours: t.actual_hours ?? '',
    }));
    return {
      columns: [
        { key: 'task_key', label: 'Key' },
        { key: 'title', label: 'Title' },
        { key: 'project', label: 'Project' },
        { key: 'assignee', label: 'Assignee' },
        { key: 'status', label: 'Status' },
        { key: 'priority', label: 'Priority' },
        { key: 'due_date', label: 'Due Date' },
        { key: 'estimated_hours', label: 'Est. Hours' },
        { key: 'actual_hours', label: 'Actual Hours' },
      ],
      rows,
      summary: { record_count: rows.length },
    };
  }

  function enrichReport(r) {
    const gen = r.generated_by ? organizationsStore.getRawMembershipById(r.generated_by) : null;
    const { storage_name: _hidden, ...publicFields } = r;
    return {
      ...publicFields,
      generated_by_name: gen?.full_name || 'TeamFlow Member',
      download_url: `/api/reports/${r.id}/download/`,
    };
  }

  return {
    REPORT_TYPES,
    resolveActor,
    getOverview,
    getProjectAnalytics,
    getTaskAnalytics,
    getTeamAnalytics,
    getEmployeeAnalytics,
    getTimeAndDeadlineAnalytics,
    getActivityAnalytics,

    listReports(params = {}, actorId = null) {
      const actor = resolveActor(actorId, params.organization || params.organization_id);
      let rows = state.reports.filter((r) => Number(r.organization) === Number(actor.organization));
      if (!PRIVILEGED_ROLES.has(actor.role)) {
        rows = rows.filter((r) => !SENSITIVE_TYPES.has(r.report_type));
      }
      return {
        count: rows.length,
        results: rows.map(enrichReport),
      };
    },

    async generateReport(payload = {}, actorId = null) {
      const orgId = toInt(payload.organization);
      if (!orgId) throw new ApiError(400, 'Organization is required.');
      const actor = resolveActor(actorId, orgId);
      const reportType = String(payload.report_type || '');
      const typeMeta = REPORT_TYPES.find((rt) => rt.id === reportType);
      if (!typeMeta) throw new ApiError(400, 'Unsupported report type.');
      if (SENSITIVE_TYPES.has(reportType) && !PRIVILEGED_ROLES.has(actor.role)) {
        throw new ApiError(403, 'Insufficient role to generate this sensitive report.');
      }
      const exportFormat = String(payload.export_format || 'csv').toLowerCase();
      if (!['csv', 'xlsx', 'pdf'].includes(exportFormat)) {
        throw new ApiError(400, 'Export format must be csv, xlsx, or pdf.');
      }
      const filters = payload.filters && typeof payload.filters === 'object' ? payload.filters : {};
      const title = String(payload.title || '').trim() || typeMeta.label;
      const { columns, rows, summary } = buildReportDataset(reportType, orgId, filters, actor.id);

      const { storageName, fileSize } = await generateReportFile({
        reportsDir,
        reportType,
        exportFormat,
        title,
        columns,
        rows,
        summary,
      });

      const report = {
        id: state.nextReportId++,
        organization: orgId,
        generated_by: actor.id,
        title,
        report_type: reportType,
        export_format: exportFormat,
        filters,
        status: 'completed',
        row_count: rows.length,
        file_size: fileSize,
        storage_name: storageName,
        summary_snapshot: summary,
        error_message: '',
        created_at: new Date().toISOString(),
      };
      state.reports.unshift(report);
      save();
      return {
        ...enrichReport(report),
        preview: { columns, rows: rows.slice(0, 100), total_rows: rows.length },
      };
    },

    getReport(reportId, actorId = null) {
      const report = state.reports.find((r) => r.id === Number(reportId));
      if (!report) throw new ApiError(404, 'Report not found.');
      const actor = resolveActor(actorId, report.organization);
      if (
        SENSITIVE_TYPES.has(report.report_type) &&
        !PRIVILEGED_ROLES.has(actor.role) &&
        Number(report.generated_by) !== Number(actor.id)
      ) {
        throw new ApiError(403, 'You do not have permission to view this report.');
      }
      const { columns, rows } = buildReportDataset(
        report.report_type,
        report.organization,
        report.filters || {},
        actor.id
      );
      return {
        ...enrichReport(report),
        preview: { columns, rows: rows.slice(0, 100), total_rows: rows.length },
      };
    },

    getReportForDownload(reportId, actorId = null) {
      const report = state.reports.find((r) => r.id === Number(reportId));
      if (!report) throw new ApiError(404, 'Report not found.');
      const actor = resolveActor(actorId, report.organization);
      if (
        SENSITIVE_TYPES.has(report.report_type) &&
        !PRIVILEGED_ROLES.has(actor.role) &&
        Number(report.generated_by) !== Number(actor.id)
      ) {
        throw new ApiError(403, 'You do not have permission to download this report.');
      }
      const absPath = resolveSafeReportPath(reportsDir, report.storage_name);
      if (!fs.existsSync(absPath)) {
        throw new ApiError(404, 'Report file is no longer available on disk.');
      }
      return { report, absPath };
    },
  };
}
