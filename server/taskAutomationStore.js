import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApiError } from './organizationsStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DATA_FILE = path.resolve(__dirname, '..', 'data', 'taskAutomation.store.json');

export const DEPENDENCY_TYPES = [
  'finish_to_start',
  'start_to_start',
  'finish_to_finish',
  'start_to_finish',
];

export const RECURRENCE_FREQUENCIES = ['daily', 'weekly', 'monthly', 'yearly', 'custom'];
export const WORKFLOW_CATEGORIES = ['backlog', 'todo', 'in_progress', 'review', 'done', 'cancelled'];
export const ALLOWED_CONDITION_FIELDS = new Set(['status', 'priority', 'assignee', 'project', 'team']);
export const ALLOWED_CONDITION_OPS = new Set(['eq', 'neq', 'in', 'exists']);
export const ALLOWED_ACTION_TYPES = new Set([
  'record_activity',
  'notify_assignee',
  'notify_project_members',
  'notify_project_manager',
  'create_reminder',
  'set_priority',
  'send_slack_notification',
  'send_teams_notification',
  'sync_google_calendar',
  'dispatch_webhook',
]);

let externalIntegrationsHook = null;

export const DEFAULT_STATUSES = [
  { slug: 'backlog', label: 'Backlog', color: '#94A3B8', category: 'backlog', position: 0, is_terminal: false, is_default: true },
  { slug: 'todo', label: 'Todo', color: '#0EA5E9', category: 'todo', position: 1, is_terminal: false, is_default: true },
  { slug: 'in_progress', label: 'In Progress', color: '#2563EB', category: 'in_progress', position: 2, is_terminal: false, is_default: true },
  { slug: 'in_review', label: 'In Review', color: '#F59E0B', category: 'review', position: 3, is_terminal: false, is_default: true },
  { slug: 'done', label: 'Done', color: '#10B981', category: 'done', position: 4, is_terminal: true, is_default: true },
  { slug: 'cancelled', label: 'Cancelled', color: '#F43F5E', category: 'cancelled', position: 5, is_terminal: true, is_default: true },
];

const WEEKDAY_NUM = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

function slugifyStatus(label) {
  return (
    String(label || '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 36) || 'custom_status'
  );
}

function addDaysIso(isoDate, days) {
  const dt = new Date(`${isoDate}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function todayInTimezone(tz = 'UTC') {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function computeNextRecurrenceDate(rule, fromDate = null) {
  const base = fromDate || rule.last_generated_for_date;
  const localToday = todayInTimezone(rule.timezone || 'UTC');
  let candidate;

  if (!base) {
    candidate = rule.start_date < localToday ? localToday : rule.start_date;
  } else {
    const interval = Math.max(1, Number(rule.interval) || 1);
    if (rule.frequency === 'daily' || rule.frequency === 'custom') {
      candidate = addDaysIso(base, interval);
    } else if (rule.frequency === 'weekly') {
      const selected = Array.isArray(rule.weekdays)
        ? rule.weekdays.map((d) => WEEKDAY_NUM[String(d).toLowerCase().slice(0, 3)]).filter((n) => n !== undefined)
        : [];
      if (selected.length > 0) {
        let cur = addDaysIso(base, 1);
        let found = null;
        for (let i = 0; i < 14 * interval; i += 1) {
          const wd = new Date(`${cur}T00:00:00Z`).getUTCDay();
          if (selected.includes(wd)) {
            found = cur;
            break;
          }
          cur = addDaysIso(cur, 1);
        }
        candidate = found || addDaysIso(base, 7 * interval);
      } else {
        candidate = addDaysIso(base, 7 * interval);
      }
    } else if (rule.frequency === 'monthly') {
      const dt = new Date(`${base}T00:00:00Z`);
      const targetMonth = dt.getUTCMonth() + interval;
      const year = dt.getUTCFullYear() + Math.floor(targetMonth / 12);
      const month = ((targetMonth % 12) + 12) % 12;
      const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
      const wantedDay = Number(rule.monthly_day) || dt.getUTCDate();
      const finalDay = Math.min(Math.max(1, wantedDay), lastDay);
      candidate = new Date(Date.UTC(year, month, finalDay)).toISOString().slice(0, 10);
    } else if (rule.frequency === 'yearly') {
      const dt = new Date(`${base}T00:00:00Z`);
      const year = dt.getUTCFullYear() + interval;
      const month = dt.getUTCMonth();
      const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
      candidate = new Date(Date.UTC(year, month, Math.min(dt.getUTCDate(), lastDay))).toISOString().slice(0, 10);
    } else {
      candidate = addDaysIso(base, interval);
    }
  }

  if (!rule.never_ends && rule.end_date && candidate > rule.end_date) {
    return null;
  }
  return candidate;
}

export function evaluateAutomationCondition(task, condition) {
  if (!condition || typeof condition !== 'object') return false;
  const { field, operator = 'eq', value } = condition;
  if (!ALLOWED_CONDITION_FIELDS.has(field) || !ALLOWED_CONDITION_OPS.has(operator)) {
    return false;
  }
  const actual = task[field];
  if (operator === 'exists') return actual !== null && actual !== undefined && actual !== '';
  if (operator === 'eq') return String(actual) === String(value);
  if (operator === 'neq') return String(actual) !== String(value);
  if (operator === 'in') {
    const arr = Array.isArray(value) ? value : [value];
    return arr.some((v) => String(v) === String(actual));
  }
  return false;
}

export function validateAutomationRulePayload(conditions = [], actions = []) {
  if (!Array.isArray(conditions)) {
    throw new ApiError(400, 'Conditions must be a list.');
  }
  for (const cond of conditions) {
    if (!cond || typeof cond !== 'object') {
      throw new ApiError(400, 'Each condition must be an object.');
    }
    if (!ALLOWED_CONDITION_FIELDS.has(cond.field)) {
      throw new ApiError(400, `Unsupported condition field '${cond.field}'.`);
    }
    if (!ALLOWED_CONDITION_OPS.has(cond.operator || 'eq')) {
      throw new ApiError(400, `Unsupported condition operator '${cond.operator}'.`);
    }
  }
  if (!Array.isArray(actions) || actions.length === 0) {
    throw new ApiError(400, 'Provide at least one automation action.');
  }
  for (const act of actions) {
    if (!act || typeof act !== 'object') {
      throw new ApiError(400, 'Each action must be an object.');
    }
    if (!ALLOWED_ACTION_TYPES.has(act.type)) {
      throw new ApiError(400, `Unsupported action type '${act.type}'.`);
    }
  }
}

function buildSeedState() {
  const now = new Date().toISOString();
  const allSlugs = DEFAULT_STATUSES.map((s) => s.slug);
  return {
    nextChecklistId: 1,
    nextDependencyId: 1,
    nextRecurrenceId: 1,
    nextWorkflowId: 2,
    nextStatusId: 7,
    nextTemplateId: 3,
    nextRuleId: 6,
    nextExecutionId: 1,
    nextTimeEntryId: 1,
    hierarchies: [], // { task_id, parent_id, created_at }
    checklists: [], // { id, task_id, title, is_completed, position, completed_by, completed_at, created_at }
    dependencies: [], // { id, task_id, depends_on_id, dependency_type, created_by, created_at }
    recurrences: [],
    recurrenceLogs: [], // { recurrence_id, scheduled_date, generated_task_id, created_at }
    workflows: [
      {
        id: 1,
        organization: 1,
        name: 'Default Workflow',
        description: 'Standard TeamFlow task delivery workflow.',
        is_default: true,
        created_at: now,
        updated_at: now,
      },
    ],
    workflowStatuses: DEFAULT_STATUSES.map((s, idx) => ({
      id: idx + 1,
      workflow_id: 1,
      ...s,
      allowed_transitions: allSlugs.filter((slug) => slug !== s.slug),
    })),
    templates: [
      {
        id: 1,
        organization: 1,
        name: 'Bug Investigation',
        description: 'Reproduce issue, isolate root cause, add regression test, and verify fix.',
        default_priority: 'high',
        default_status: 'todo',
        estimated_hours: 4,
        default_labels: ['bug', 'triage'],
        checklist_items: [
          'Reproduce issue locally',
          'Identify root cause & impacted module',
          'Implement fix with regression test',
          'Verify in staging preview',
        ],
        subtasks: ['Add automated regression test', 'Update release notes'],
        default_assignee_rule: 'creator',
        created_by: 1,
        created_at: now,
        updated_at: now,
      },
      {
        id: 2,
        organization: 1,
        name: 'Feature Delivery',
        description: 'Standard end-to-end delivery template from technical spec to launch.',
        default_priority: 'medium',
        default_status: 'backlog',
        estimated_hours: 12,
        default_labels: ['feature'],
        checklist_items: [
          'Confirm acceptance criteria',
          'Implement API and UI changes',
          'Run automated test suite',
          'Complete peer code review',
        ],
        subtasks: ['Backend endpoint implementation', 'Frontend UI integration'],
        default_assignee_rule: 'project_manager',
        created_by: 1,
        created_at: now,
        updated_at: now,
      },
    ],
    automationRules: [
      {
        id: 1,
        organization: 1,
        name: 'Notify on Task Completion',
        description: 'Record completion activity and notify project members when a task moves to Done.',
        trigger: 'status_changed',
        conditions: [{ field: 'status', operator: 'eq', value: 'done' }],
        actions: [
          { type: 'record_activity', message: 'Task completed — automation recorded completion.' },
          { type: 'notify_project_members', message: 'A task in your project has been marked Done.' },
        ],
        is_enabled: true,
        created_by: 1,
        created_at: now,
        updated_at: now,
      },
      {
        id: 2,
        organization: 1,
        name: 'Notify Assignee on Assignment',
        description: 'Alert employees immediately when a task is assigned to them.',
        trigger: 'task_assigned',
        conditions: [{ field: 'assignee', operator: 'exists', value: true }],
        actions: [
          { type: 'notify_assignee', message: 'You have been assigned to a task.' },
        ],
        is_enabled: true,
        created_by: 1,
        created_at: now,
        updated_at: now,
      },
      {
        id: 3,
        organization: 1,
        name: 'Approaching Due Date Reminder',
        description: 'Send a reminder notification before SLA deadline expires.',
        trigger: 'due_approaching',
        conditions: [],
        actions: [
          { type: 'create_reminder', message: 'Task deadline is approaching soon.' },
        ],
        is_enabled: true,
        created_by: 1,
        created_at: now,
        updated_at: now,
      },
      {
        id: 4,
        organization: 1,
        name: 'Overdue Task Escalation',
        description: 'Escalate overdue tasks to the assignee and project manager.',
        trigger: 'task_overdue',
        conditions: [],
        actions: [
          { type: 'notify_assignee', message: 'Your task is overdue and needs attention.' },
          { type: 'notify_project_manager', message: 'A project task has become overdue.' },
        ],
        is_enabled: true,
        created_by: 1,
        created_at: now,
        updated_at: now,
      },
      {
        id: 5,
        organization: 1,
        name: 'Critical Priority Alert',
        description: 'Alert stakeholders when task priority is escalated to Critical.',
        trigger: 'priority_changed',
        conditions: [{ field: 'priority', operator: 'eq', value: 'critical' }],
        actions: [
          { type: 'notify_project_manager', message: 'A task priority was escalated to Critical.' },
          { type: 'record_activity', message: 'Priority escalated to Critical — stakeholders alerted.' },
        ],
        is_enabled: true,
        created_by: 1,
        created_at: now,
        updated_at: now,
      },
    ],
    executions: [],
    timeEntries: [], // { id, task_id, user_id, started_at, ended_at, duration_minutes, note, is_running, is_paused, accumulated_minutes, created_at }
    slas: [], // { task_id, target_hours, reminder_hours_before, started_at, due_at, escalation_enabled, reminder_sent_at, breach_notified_at, updated_at }
  };
}

export function createTaskAutomationStore(
  organizationsStore,
  teamsStore,
  projectsStore,
  tasksStore,
  notificationsStore = null,
  { filePath = DEFAULT_DATA_FILE, persist = true } = {}
) {
  function load() {
    if (persist && fs.existsSync(filePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (parsed && Array.isArray(parsed.workflows)) return parsed;
      } catch {
        // Fallback to seed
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

  function resolveActor(actorId, expectedOrgId = null) {
    const idNum = Number(actorId) || 1;
    const actor = organizationsStore.getRawMembershipById(idNum);
    if (!actor) throw new ApiError(404, 'Active employee identity not found.');
    if (expectedOrgId != null && actor.organization !== Number(expectedOrgId)) {
      throw new ApiError(403, 'You do not have permission to access another organization.');
    }
    return actor;
  }

  function requireAdmin(actorId, orgId) {
    const actor = resolveActor(actorId, orgId);
    if (actor.role !== 'organization_admin') {
      throw new ApiError(403, 'Only organization administrators can modify this configuration.');
    }
    return actor;
  }

  function ensureOrgWorkflow(orgId) {
    const targetOrg = Number(orgId);
    let wf = state.workflows.find((w) => w.organization === targetOrg && w.is_default);
    if (!wf) {
      const now = new Date().toISOString();
      wf = {
        id: state.nextWorkflowId++,
        organization: targetOrg,
        name: 'Default Workflow',
        description: 'Standard TeamFlow task delivery workflow.',
        is_default: true,
        created_at: now,
        updated_at: now,
      };
      state.workflows.push(wf);
      const allSlugs = DEFAULT_STATUSES.map((s) => s.slug);
      for (const s of DEFAULT_STATUSES) {
        state.workflowStatuses.push({
          id: state.nextStatusId++,
          workflow_id: wf.id,
          ...s,
          allowed_transitions: allSlugs.filter((slug) => slug !== s.slug),
        });
      }
      save();
    }
    return wf;
  }

  function getStatusesForOrg(orgId) {
    const wf = ensureOrgWorkflow(orgId);
    return state.workflowStatuses
      .filter((s) => s.workflow_id === wf.id)
      .sort((a, b) => a.position - b.position || a.id - b.id);
  }

  function validateStatusTransition(orgId, fromSlug, toSlug) {
    const statuses = getStatusesForOrg(orgId);
    const fromDef = statuses.find((s) => s.slug === fromSlug);
    const toDef = statuses.find((s) => s.slug === toSlug);
    if (!toDef) {
      throw new ApiError(400, `Status '${toSlug}' is not configured in this workflow.`);
    }
    if (fromDef && Array.isArray(fromDef.allowed_transitions) && fromDef.allowed_transitions.length > 0) {
      if (!fromDef.allowed_transitions.includes(toSlug)) {
        throw new ApiError(
          400,
          `Transition from '${fromDef.label}' to '${toDef.label}' is blocked by your workflow rules.`
        );
      }
    }
  }

  function hasHierarchyCycle(taskId, parentId) {
    const tId = Number(taskId);
    const pId = Number(parentId);
    if (tId === pId) return true;
    const visited = new Set([tId]);
    let cur = pId;
    while (cur) {
      if (visited.has(cur)) return true;
      visited.add(cur);
      const link = state.hierarchies.find((h) => h.task_id === cur);
      cur = link ? link.parent_id : null;
    }
    return false;
  }

  function hasDependencyCycle(taskId, dependsOnId) {
    const tId = Number(taskId);
    const dId = Number(dependsOnId);
    if (tId === dId) return true;
    const stack = [dId];
    const visited = new Set();
    while (stack.length > 0) {
      const current = stack.pop();
      if (current === tId) return true;
      if (visited.has(current)) continue;
      visited.add(current);
      const next = state.dependencies
        .filter((dep) => dep.task_id === current)
        .map((dep) => dep.depends_on_id);
      stack.push(...next);
    }
    return false;
  }

  function sendNotification({ orgId, recipientId, category = 'TASK', title, message, actionUrl, taskId = null, dedupKey = null }) {
    if (!notificationsStore || !recipientId) return;
    if (typeof notificationsStore.createNotification === 'function') {
      try {
        notificationsStore.createNotification({
          organization: orgId,
          recipient: recipientId,
          notification_type: category === 'REMINDER' ? 'TASK_REMINDER' : 'TASK_AUTOMATION',
          category,
          title,
          message,
          related_object_type: taskId ? 'task' : '',
          related_object_id: taskId ? String(taskId) : '',
          action_url: actionUrl,
          priority: category === 'REMINDER' ? 'HIGH' : 'NORMAL',
          dedup_key: dedupKey,
          allow_self: true,
        });
      } catch {
        // Non-blocking notification failure
      }
    }
  }

  function runAutomations(task, trigger, { actorId = null, eventKey = null, depth = 0 } = {}) {
    if (!task || depth > 1) return [];
    const rules = state.automationRules.filter(
      (r) => r.organization === task.organization && r.trigger === trigger && r.is_enabled
    );
    const results = [];
    const bucket = eventKey || new Date().toISOString().slice(0, 13);

    for (const rule of rules) {
      const dedupKey = `rule:${rule.id}:task:${task.id}:trig:${trigger}:key:${bucket}`;
      if (state.executions.some((ex) => ex.dedup_key === dedupKey)) {
        continue;
      }
      const matched = (rule.conditions || []).every((cond) =>
        evaluateAutomationCondition(task, cond)
      );
      if (!matched) {
        const skipped = {
          id: state.nextExecutionId++,
          rule_id: rule.id,
          task_id: task.id,
          task_key: task.task_key,
          trigger,
          dedup_key: dedupKey,
          status: 'skipped',
          summary: 'Conditions did not match.',
          executed_at: new Date().toISOString(),
        };
        state.executions.unshift(skipped);
        results.push(skipped);
        continue;
      }

      const summaries = [];
      const project = projectsStore.getRawProjectById(task.project);
      for (const action of rule.actions || []) {
        const msg =
          action.message ||
          `Automation '${rule.name}' triggered on ${task.task_key} (${task.title}).`;
        if (action.type === 'record_activity') {
          if (typeof tasksStore.recordTaskActivity === 'function') {
            tasksStore.recordTaskActivity(task.id, 'automation_triggered', msg.slice(0, 250), actorId);
          }
          summaries.push('Recorded activity');
        } else if (action.type === 'notify_assignee' && task.assignee) {
          sendNotification({
            orgId: task.organization,
            recipientId: task.assignee,
            title: `Automation: ${task.task_key}`,
            message: msg,
            actionUrl: `/tasks/${task.id}`,
          });
          summaries.push('Notified assignee');
        } else if (action.type === 'notify_project_manager' && project?.project_manager) {
          sendNotification({
            orgId: task.organization,
            recipientId: project.project_manager,
            title: `Escalation: ${task.task_key}`,
            message: msg,
            actionUrl: `/tasks/${task.id}`,
          });
          summaries.push('Notified project manager');
        } else if (action.type === 'notify_project_members' && project) {
          const memberIds = new Set();
          if (task.assignee) memberIds.add(task.assignee);
          if (project.project_manager) memberIds.add(project.project_manager);
          if (typeof projectsStore.listMembers === 'function') {
            try {
              for (const m of projectsStore.listMembers(project.id)?.results || []) {
                if (m.employee) memberIds.add(m.employee);
              }
            } catch {
              // Ignore
            }
          }
          for (const mid of memberIds) {
            sendNotification({
              orgId: task.organization,
              recipientId: mid,
              title: `Project Update: ${task.task_key}`,
              message: msg,
              actionUrl: `/tasks/${task.id}`,
            });
          }
          summaries.push(`Notified ${memberIds.size} member(s)`);
        } else if (action.type === 'create_reminder' && task.assignee) {
          sendNotification({
            orgId: task.organization,
            recipientId: task.assignee,
            category: 'REMINDER',
            title: `Reminder: ${task.task_key}`,
            message: msg,
            actionUrl: `/tasks/${task.id}`,
          });
          summaries.push('Created reminder');
        } else if (action.type === 'set_priority' && ['low', 'medium', 'high', 'critical'].includes(action.value)) {
          if (task.priority !== action.value) {
            task.priority = action.value;
            summaries.push(`Set priority to ${action.value}`);
          }
        } else if (
          ['send_slack_notification', 'send_teams_notification', 'sync_google_calendar', 'dispatch_webhook'].includes(action.type) &&
          typeof externalIntegrationsHook === 'function'
        ) {
          Promise.resolve(
            externalIntegrationsHook(action, {
              task,
              project,
              organization: task.organization,
              actorId,
              message: msg,
            })
          ).catch(() => {});
          summaries.push(`Queued integration action: ${action.type}`);
        }
      }

      const execRecord = {
        id: state.nextExecutionId++,
        rule_id: rule.id,
        task_id: task.id,
        task_key: task.task_key,
        trigger,
        dedup_key: dedupKey,
        status: 'executed',
        summary: summaries.join('; ') || 'Executed.',
        executed_at: new Date().toISOString(),
      };
      state.executions.unshift(execRecord);
      results.push(execRecord);
    }

    if (results.length > 0) {
      if (state.executions.length > 500) state.executions = state.executions.slice(0, 500);
      save();
    }
    return results;
  }

  function recomputeTaskActualHours(taskId) {
    const totalMinutes = state.timeEntries
      .filter((e) => e.task_id === Number(taskId))
      .reduce((sum, e) => sum + (Number(e.duration_minutes) || 0), 0);
    const task = tasksStore.getRawTaskById(taskId);
    if (task) {
      task.actual_hours = Number((totalMinutes / 60).toFixed(2));
    }
    return totalMinutes;
  }

  function computeSLAState(sla) {
    const task = tasksStore.getRawTaskById(sla.task_id);
    const now = Date.now();
    const dueMs = new Date(sla.due_at).getTime();
    const remainingMinutes = Math.round((dueMs - now) / 60000);
    const isDone = task?.status === 'done' || task?.status === 'cancelled';
    const isBreached = !isDone && remainingMinutes < 0;
    const isWarning = !isDone && remainingMinutes >= 0 && remainingMinutes <= sla.reminder_hours_before * 60;
    return {
      configured: true,
      task_id: sla.task_id,
      target_hours: Number(sla.target_hours),
      reminder_hours_before: Number(sla.reminder_hours_before),
      started_at: sla.started_at,
      due_at: sla.due_at,
      escalation_enabled: Boolean(sla.escalation_enabled),
      remaining_minutes: remainingMinutes,
      is_breached: isBreached,
      is_warning: isWarning,
      calculation_basis: 'wall_clock',
      reminder_sent_at: sla.reminder_sent_at || null,
      breach_notified_at: sla.breach_notified_at || null,
    };
  }

  // Attach workflow & automation hooks into tasksStore so Kanban and Task CRUD stay synchronized
  if (typeof tasksStore.setWorkflowProvider === 'function') {
    tasksStore.setWorkflowProvider(getStatusesForOrg);
  }
  if (typeof tasksStore.setTransitionValidator === 'function') {
    tasksStore.setTransitionValidator(validateStatusTransition);
  }
  if (typeof tasksStore.setAutomationHook === 'function') {
    tasksStore.setAutomationHook(runAutomations);
  }

  return {
    setIntegrationsHook(fn) {
      externalIntegrationsHook = fn;
    },

    // -------- Subtasks --------
    listSubtasks(taskId, actorId = null) {
      const parent = tasksStore.getTask(taskId);
      resolveActor(actorId, parent.organization);
      const links = state.hierarchies.filter((h) => h.parent_id === parent.id);
      const results = [];
      for (const link of links) {
        const raw = tasksStore.getRawTaskById(link.task_id);
        if (!raw) continue;
        const emp = raw.assignee ? organizationsStore.getRawMembershipById(raw.assignee) : null;
        results.push({
          id: raw.id,
          task_key: raw.task_key,
          title: raw.title,
          description: raw.description,
          status: raw.status,
          priority: raw.priority,
          due_date: raw.due_date,
          assignee: raw.assignee,
          assignee_name: emp?.full_name || null,
          parent_task: parent.id,
          parent_task_key: parent.task_key,
        });
      }
      const parentLink = state.hierarchies.find((h) => h.task_id === parent.id);
      const parentTask = parentLink ? tasksStore.getRawTaskById(parentLink.parent_id) : null;
      const completed = results.filter((item) => item.status === 'done').length;
      return {
        parent_task: parentTask
          ? { id: parentTask.id, task_key: parentTask.task_key, title: parentTask.title }
          : null,
        completed_count: completed,
        total_count: results.length,
        results,
      };
    },

    createSubtask(parentTaskId, payload = {}, actorId = null) {
      const parent = tasksStore.getTask(parentTaskId);
      resolveActor(actorId, parent.organization);
      const title = String(payload.title || '').trim();
      if (title.length < 2) {
        throw new ApiError(400, 'Subtask title must be at least 2 characters.', {
          title: 'Subtask title must be at least 2 characters.',
        });
      }
      const created = tasksStore.createTask(
        {
          organization: parent.organization,
          project: parent.project,
          team: parent.team || null,
          title,
          description: payload.description || '',
          assignee: payload.assignee || null,
          priority: payload.priority || 'medium',
          status: payload.status || 'todo',
          due_date: payload.due_date || null,
        },
        actorId
      );
      state.hierarchies.push({
        task_id: created.id,
        parent_id: parent.id,
        created_at: new Date().toISOString(),
      });
      if (typeof tasksStore.recordTaskActivity === 'function') {
        tasksStore.recordTaskActivity(parent.id, 'subtask_added', `Added subtask ${created.task_key}: ${created.title}.`, actorId);
      }
      save();
      return { ...created, parent_task: parent.id, parent_task_key: parent.task_key };
    },

    updateSubtask(subtaskId, payload = {}, actorId = null) {
      const raw = tasksStore.getRawTaskById(subtaskId);
      if (!raw) throw new ApiError(404, 'Subtask not found.');
      resolveActor(actorId, raw.organization);
      if (payload.parent_task !== undefined && payload.parent_task !== null && payload.parent_task !== '') {
        const nextParent = tasksStore.getRawTaskById(payload.parent_task);
        if (!nextParent) throw new ApiError(404, 'Parent task not found.');
        if (nextParent.organization !== raw.organization || nextParent.project !== raw.project) {
          throw new ApiError(400, 'Parent task must belong to the same organization and project.');
        }
        if (hasHierarchyCycle(raw.id, nextParent.id)) {
          throw new ApiError(400, 'Circular parent-child relationship detected.');
        }
        const existingLink = state.hierarchies.find((h) => h.task_id === raw.id);
        if (existingLink) existingLink.parent_id = nextParent.id;
        else state.hierarchies.push({ task_id: raw.id, parent_id: nextParent.id, created_at: new Date().toISOString() });
        save();
      }
      const { parent_task, ...taskPatch } = payload;
      return tasksStore.updateTask(raw.id, taskPatch, { partial: true, actorId });
    },

    deleteSubtask(subtaskId, actorId = null) {
      const raw = tasksStore.getRawTaskById(subtaskId);
      if (!raw) throw new ApiError(404, 'Subtask not found.');
      resolveActor(actorId, raw.organization);
      state.hierarchies = state.hierarchies.filter((h) => h.task_id !== raw.id && h.parent_id !== raw.id);
      tasksStore.deleteTask(raw.id);
      save();
    },

    // -------- Checklists --------
    listChecklist(taskId, actorId = null) {
      const task = tasksStore.getTask(taskId);
      resolveActor(actorId, task.organization);
      const rows = state.checklists
        .filter((c) => c.task_id === task.id)
        .sort((a, b) => a.position - b.position || a.id - b.id);
      const completed = rows.filter((r) => r.is_completed).length;
      return { completed_count: completed, total_count: rows.length, results: rows };
    },

    addChecklistItem(taskId, payload = {}, actorId = null) {
      const task = tasksStore.getTask(taskId);
      resolveActor(actorId, task.organization);
      const title = String(payload.title || '').trim();
      if (!title) throw new ApiError(400, 'Checklist item title is required.', { title: 'Required.' });
      const row = {
        id: state.nextChecklistId++,
        task_id: task.id,
        title: title.slice(0, 240),
        is_completed: false,
        position: state.checklists.filter((c) => c.task_id === task.id).length,
        completed_by: null,
        completed_at: null,
        created_at: new Date().toISOString(),
      };
      state.checklists.push(row);
      save();
      return row;
    },

    updateChecklistItem(itemId, payload = {}, actorId = null) {
      const row = state.checklists.find((c) => c.id === Number(itemId));
      if (!row) throw new ApiError(404, 'Checklist item not found.');
      const task = tasksStore.getTask(row.task_id);
      const actor = resolveActor(actorId, task.organization);
      if (payload.title !== undefined) {
        const title = String(payload.title).trim();
        if (!title) throw new ApiError(400, 'Title cannot be empty.');
        row.title = title.slice(0, 240);
      }
      if (payload.is_completed !== undefined) {
        row.is_completed = Boolean(payload.is_completed);
        row.completed_by = row.is_completed ? actor.id : null;
        row.completed_at = row.is_completed ? new Date().toISOString() : null;
      }
      save();
      return row;
    },

    deleteChecklistItem(itemId, actorId = null) {
      const row = state.checklists.find((c) => c.id === Number(itemId));
      if (!row) throw new ApiError(404, 'Checklist item not found.');
      const task = tasksStore.getTask(row.task_id);
      resolveActor(actorId, task.organization);
      state.checklists = state.checklists.filter((c) => c.id !== row.id);
      save();
    },

    // -------- Dependencies --------
    listDependencies(taskId, actorId = null) {
      const task = tasksStore.getTask(taskId);
      resolveActor(actorId, task.organization);
      const serialize = (dep) => {
        const t = tasksStore.getRawTaskById(dep.task_id);
        const d = tasksStore.getRawTaskById(dep.depends_on_id);
        return {
          id: dep.id,
          task: dep.task_id,
          task_key: t?.task_key || '',
          task_title: t?.title || '',
          task_status: t?.status || '',
          depends_on: dep.depends_on_id,
          depends_on_key: d?.task_key || '',
          depends_on_title: d?.title || '',
          depends_on_status: d?.status || '',
          dependency_type: dep.dependency_type,
          created_at: dep.created_at,
        };
      };
      const blockedBy = state.dependencies.filter((d) => d.task_id === task.id).map(serialize);
      const blocking = state.dependencies.filter((d) => d.depends_on_id === task.id).map(serialize);
      const hasUnfinishedBlocker = blockedBy.some(
        (d) => d.depends_on_status !== 'done' && d.depends_on_status !== 'cancelled'
      );
      return { has_unfinished_blocker: hasUnfinishedBlocker, blocked_by: blockedBy, blocking };
    },

    addDependency(taskId, payload = {}, actorId = null) {
      const task = tasksStore.getTask(taskId);
      const actor = resolveActor(actorId, task.organization);
      const targetId = Number(payload.depends_on);
      const depType = String(payload.dependency_type || 'finish_to_start').trim();
      if (!DEPENDENCY_TYPES.includes(depType)) {
        throw new ApiError(400, 'Select a valid dependency type.');
      }
      const target = tasksStore.getRawTaskById(targetId);
      if (!target) throw new ApiError(404, 'Target task not found.');
      if (task.id === target.id) {
        throw new ApiError(400, 'A task cannot depend on itself.');
      }
      if (task.organization !== target.organization || task.project !== target.project) {
        throw new ApiError(400, 'Dependencies must stay within the same organization and project.');
      }
      if (
        state.dependencies.some(
          (d) => d.task_id === task.id && d.depends_on_id === target.id && d.dependency_type === depType
        )
      ) {
        throw new ApiError(400, 'This dependency already exists.');
      }
      if (hasDependencyCycle(task.id, target.id)) {
        throw new ApiError(400, 'Cannot add dependency because it creates a circular dependency chain.');
      }
      const row = {
        id: state.nextDependencyId++,
        task_id: task.id,
        depends_on_id: target.id,
        dependency_type: depType,
        created_by: actor.id,
        created_at: new Date().toISOString(),
      };
      state.dependencies.push(row);
      if (typeof tasksStore.recordTaskActivity === 'function') {
        tasksStore.recordTaskActivity(
          task.id,
          'dependency_added',
          `Added ${depType.replace(/_/g, ' ')} dependency on ${target.task_key}.`,
          actor.id
        );
      }
      save();
      return {
        ...row,
        task: row.task_id,
        depends_on: row.depends_on_id,
        task_key: task.task_key,
        depends_on_key: target.task_key,
        depends_on_title: target.title,
        depends_on_status: target.status,
      };
    },

    deleteDependency(depId, actorId = null) {
      const row = state.dependencies.find((d) => d.id === Number(depId));
      if (!row) throw new ApiError(404, 'Dependency not found.');
      const task = tasksStore.getTask(row.task_id);
      resolveActor(actorId, task.organization);
      state.dependencies = state.dependencies.filter((d) => d.id !== row.id);
      save();
    },

    listRelatedTasks(taskId, actorId = null) {
      const task = tasksStore.getTask(taskId);
      resolveActor(actorId, task.organization);
      const siblings = tasksStore
        .getRawTasksByOrganization(task.organization)
        .filter((t) => t.project === task.project && t.id !== task.id)
        .slice(0, 8)
        .map((t) => ({
          id: t.id,
          task_key: t.task_key,
          title: t.title,
          status: t.status,
          priority: t.priority,
          due_date: t.due_date,
        }));
      return { results: siblings };
    },

    // -------- Recurrences --------
    listRecurrences(orgId, actorId = null) {
      const actor = resolveActor(actorId, orgId || null);
      const rows = state.recurrences
        .filter((r) => r.organization === actor.organization)
        .map((r) => {
          const tpl = tasksStore.getRawTaskById(r.template_task);
          return {
            ...r,
            template_task_key: tpl?.task_key || '',
            template_task_title: tpl?.title || '',
          };
        });
      return { count: rows.length, results: rows };
    },

    createRecurrence(payload = {}, actorId = null) {
      const tpl = tasksStore.getTask(payload.template_task);
      const actor = resolveActor(actorId, tpl.organization);
      const freq = String(payload.frequency || 'weekly').trim();
      if (!RECURRENCE_FREQUENCIES.includes(freq)) {
        throw new ApiError(400, 'Select a valid recurrence frequency.');
      }
      const interval = Number(payload.interval || 1);
      if (!Number.isInteger(interval) || interval < 1) {
        throw new ApiError(400, 'Repeat interval must be at least 1.');
      }
      const startDate = String(payload.start_date || todayInTimezone(payload.timezone || 'UTC')).trim();
      const endDate = payload.never_ends ? null : payload.end_date || null;
      if (endDate && endDate < startDate) {
        throw new ApiError(400, 'End date cannot precede start date.');
      }
      const now = new Date().toISOString();
      const rec = {
        id: state.nextRecurrenceId++,
        organization: tpl.organization,
        template_task: tpl.id,
        frequency: freq,
        interval,
        weekdays: Array.isArray(payload.weekdays) ? payload.weekdays : [],
        monthly_day: payload.monthly_day ? Number(payload.monthly_day) : null,
        timezone: payload.timezone || 'UTC',
        start_date: startDate,
        end_date: endDate,
        never_ends: Boolean(payload.never_ends),
        status: 'active',
        last_generated_for_date: null,
        next_run_date: null,
        created_by: actor.id,
        created_at: now,
        updated_at: now,
      };
      rec.next_run_date = computeNextRecurrenceDate(rec);
      state.recurrences.unshift(rec);
      save();
      return { ...rec, template_task_key: tpl.task_key, template_task_title: tpl.title };
    },

    updateRecurrence(recId, payload = {}, actorId = null) {
      const rec = state.recurrences.find((r) => r.id === Number(recId));
      if (!rec) throw new ApiError(404, 'Recurrence rule not found.');
      resolveActor(actorId, rec.organization);
      if (payload.frequency !== undefined) {
        if (!RECURRENCE_FREQUENCIES.includes(payload.frequency)) {
          throw new ApiError(400, 'Invalid frequency.');
        }
        rec.frequency = payload.frequency;
      }
      if (payload.interval !== undefined) rec.interval = Math.max(1, Number(payload.interval) || 1);
      if (payload.weekdays !== undefined) rec.weekdays = Array.isArray(payload.weekdays) ? payload.weekdays : [];
      if (payload.monthly_day !== undefined) rec.monthly_day = payload.monthly_day ? Number(payload.monthly_day) : null;
      if (payload.timezone !== undefined) rec.timezone = payload.timezone || 'UTC';
      if (payload.start_date !== undefined) rec.start_date = payload.start_date;
      if (payload.never_ends !== undefined) rec.never_ends = Boolean(payload.never_ends);
      if (payload.end_date !== undefined) rec.end_date = rec.never_ends ? null : payload.end_date || null;
      if (rec.status === 'active') rec.next_run_date = computeNextRecurrenceDate(rec);
      rec.updated_at = new Date().toISOString();
      save();
      return rec;
    },

    setRecurrenceStatus(recId, nextStatus, actorId = null) {
      const rec = state.recurrences.find((r) => r.id === Number(recId));
      if (!rec) throw new ApiError(404, 'Recurrence rule not found.');
      resolveActor(actorId, rec.organization);
      rec.status = nextStatus;
      rec.next_run_date = nextStatus === 'active' ? computeNextRecurrenceDate(rec) : null;
      rec.updated_at = new Date().toISOString();
      save();
      return rec;
    },

    generateDueRecurrences(asOfDate = null) {
      let generated = 0;
      for (const rec of state.recurrences) {
        if (rec.status !== 'active' || !rec.next_run_date) continue;
        const today = asOfDate || todayInTimezone(rec.timezone || 'UTC');
        if (rec.next_run_date > today) continue;
        const scheduled = rec.next_run_date;
        if (state.recurrenceLogs.some((l) => l.recurrence_id === rec.id && l.scheduled_date === scheduled)) {
          continue;
        }
        const tpl = tasksStore.getRawTaskById(rec.template_task);
        if (!tpl) continue;
        const created = tasksStore.createTask(
          {
            organization: rec.organization,
            project: tpl.project,
            team: tpl.team,
            title: tpl.title,
            description: tpl.description,
            assignee: tpl.assignee,
            priority: tpl.priority,
            status: 'todo',
            start_date: scheduled,
            due_date: scheduled,
            estimated_hours: tpl.estimated_hours,
          },
          rec.created_by
        );
        state.recurrenceLogs.push({
          recurrence_id: rec.id,
          scheduled_date: scheduled,
          generated_task_id: created.id,
          created_at: new Date().toISOString(),
        });
        if (typeof tasksStore.recordTaskActivity === 'function') {
          tasksStore.recordTaskActivity(
            created.id,
            'recurrence_generated',
            `Generated automatically from recurrence #${rec.id} for ${scheduled}.`,
            rec.created_by
          );
        }
        rec.last_generated_for_date = scheduled;
        const nextDt = computeNextRecurrenceDate(rec, scheduled);
        rec.next_run_date = nextDt;
        if (!nextDt) rec.status = 'cancelled';
        rec.updated_at = new Date().toISOString();
        generated += 1;
      }
      if (generated > 0) save();
      return { generated };
    },

    // -------- Workflows --------
    listWorkflows(orgId, actorId = null) {
      const actor = resolveActor(actorId, orgId || null);
      ensureOrgWorkflow(actor.organization);
      const rows = state.workflows
        .filter((w) => w.organization === actor.organization)
        .map((w) => ({
          ...w,
          statuses: state.workflowStatuses
            .filter((s) => s.workflow_id === w.id)
            .sort((a, b) => a.position - b.position || a.id - b.id)
            .map((s) => ({
              ...s,
              task_count: tasksStore.countTasksByStatus(actor.organization, s.slug),
            })),
        }));
      return { count: rows.length, results: rows };
    },

    createWorkflow(payload = {}, actorId = null) {
      const orgId = Number(payload.organization) || 1;
      requireAdmin(actorId, orgId);
      const name = String(payload.name || '').trim();
      if (name.length < 2) throw new ApiError(400, 'Workflow name must be at least 2 characters.');
      const now = new Date().toISOString();
      const wf = {
        id: state.nextWorkflowId++,
        organization: orgId,
        name,
        description: String(payload.description || '').trim(),
        is_default: false,
        created_at: now,
        updated_at: now,
      };
      state.workflows.push(wf);
      save();
      return { ...wf, statuses: [] };
    },

    updateWorkflow(wfId, payload = {}, actorId = null) {
      const wf = state.workflows.find((w) => w.id === Number(wfId));
      if (!wf) throw new ApiError(404, 'Workflow not found.');
      requireAdmin(actorId, wf.organization);
      if (payload.name !== undefined) {
        const name = String(payload.name).trim();
        if (name.length < 2) throw new ApiError(400, 'Workflow name must be at least 2 characters.');
        wf.name = name;
      }
      if (payload.description !== undefined) wf.description = String(payload.description).trim();
      wf.updated_at = new Date().toISOString();
      save();
      return wf;
    },

    listWorkflowStatuses(wfId, actorId = null) {
      const wf = state.workflows.find((w) => w.id === Number(wfId));
      if (!wf) throw new ApiError(404, 'Workflow not found.');
      resolveActor(actorId, wf.organization);
      const results = state.workflowStatuses
        .filter((s) => s.workflow_id === wf.id)
        .sort((a, b) => a.position - b.position || a.id - b.id)
        .map((s) => ({
          ...s,
          task_count: tasksStore.countTasksByStatus(wf.organization, s.slug),
        }));
      return { results };
    },

    addWorkflowStatus(wfId, payload = {}, actorId = null) {
      const wf = state.workflows.find((w) => w.id === Number(wfId));
      if (!wf) throw new ApiError(404, 'Workflow not found.');
      requireAdmin(actorId, wf.organization);
      const label = String(payload.label || '').trim();
      if (label.length < 2) throw new ApiError(400, 'Status label must be at least 2 characters.');
      const slug = slugifyStatus(payload.slug || label);
      if (state.workflowStatuses.some((s) => s.workflow_id === wf.id && s.slug === slug)) {
        throw new ApiError(400, `Status slug '${slug}' already exists in this workflow.`);
      }
      const category = WORKFLOW_CATEGORIES.includes(payload.category) ? payload.category : 'in_progress';
      const existing = state.workflowStatuses.filter((s) => s.workflow_id === wf.id);
      const newStatus = {
        id: state.nextStatusId++,
        workflow_id: wf.id,
        slug,
        label,
        color: /^#[0-9a-fA-F]{6}$/.test(String(payload.color || '')) ? payload.color : '#6366F1',
        category,
        position: payload.position !== undefined ? Number(payload.position) : existing.length,
        is_terminal: Boolean(payload.is_terminal),
        is_default: false,
        allowed_transitions: Array.isArray(payload.allowed_transitions)
          ? payload.allowed_transitions
          : existing.map((s) => s.slug),
      };
      // Automatically permit existing statuses to transition into the newly added status
      for (const s of existing) {
        if (Array.isArray(s.allowed_transitions) && !s.allowed_transitions.includes(slug)) {
          s.allowed_transitions.push(slug);
        }
      }
      state.workflowStatuses.push(newStatus);
      save();
      return { ...newStatus, task_count: 0 };
    },

    updateWorkflowStatus(wfId, statusId, payload = {}, actorId = null) {
      const wf = state.workflows.find((w) => w.id === Number(wfId));
      if (!wf) throw new ApiError(404, 'Workflow not found.');
      requireAdmin(actorId, wf.organization);
      const st = state.workflowStatuses.find((s) => s.workflow_id === wf.id && s.id === Number(statusId));
      if (!st) throw new ApiError(404, 'Workflow status not found.');
      if (payload.label !== undefined) {
        const label = String(payload.label).trim();
        if (label.length < 2) throw new ApiError(400, 'Label must be at least 2 characters.');
        st.label = label;
      }
      if (payload.color !== undefined && /^#[0-9a-fA-F]{6}$/.test(String(payload.color))) {
        st.color = payload.color;
      }
      if (payload.category !== undefined && WORKFLOW_CATEGORIES.includes(payload.category)) {
        st.category = payload.category;
      }
      if (payload.position !== undefined && Number.isFinite(Number(payload.position))) {
        st.position = Number(payload.position);
      }
      if (payload.is_terminal !== undefined) st.is_terminal = Boolean(payload.is_terminal);
      if (Array.isArray(payload.allowed_transitions)) {
        st.allowed_transitions = payload.allowed_transitions.filter((slug) => slug !== st.slug);
      }
      save();
      return { ...st, task_count: tasksStore.countTasksByStatus(wf.organization, st.slug) };
    },

    deleteWorkflowStatus(wfId, statusId, { migrate_to = null } = {}, actorId = null) {
      const wf = state.workflows.find((w) => w.id === Number(wfId));
      if (!wf) throw new ApiError(404, 'Workflow not found.');
      requireAdmin(actorId, wf.organization);
      const st = state.workflowStatuses.find((s) => s.workflow_id === wf.id && s.id === Number(statusId));
      if (!st) throw new ApiError(404, 'Workflow status not found.');
      if (st.is_default) {
        throw new ApiError(400, 'Default system statuses cannot be deleted.');
      }
      const usageCount = tasksStore.countTasksByStatus(wf.organization, st.slug);
      if (usageCount > 0) {
        if (!migrate_to) {
          throw new ApiError(
            400,
            `Cannot delete '${st.label}' because ${usageCount} task(s) use it. Specify migrate_to status.`
          );
        }
        const target = state.workflowStatuses.find(
          (s) => s.workflow_id === wf.id && s.slug === migrate_to && s.id !== st.id
        );
        if (!target) throw new ApiError(400, 'Invalid migration target status.');
        tasksStore.migrateTasksStatus(wf.organization, st.slug, target.slug);
      }
      state.workflowStatuses = state.workflowStatuses.filter((s) => s.id !== st.id);
      for (const s of state.workflowStatuses) {
        if (s.workflow_id === wf.id && Array.isArray(s.allowed_transitions)) {
          s.allowed_transitions = s.allowed_transitions.filter((slug) => slug !== st.slug);
        }
      }
      save();
    },

    // -------- Task Templates --------
    listTemplates(orgId, actorId = null) {
      const actor = resolveActor(actorId, orgId || null);
      const results = state.templates.filter((t) => t.organization === actor.organization);
      return { count: results.length, results };
    },

    createTemplate(payload = {}, actorId = null) {
      const orgId = Number(payload.organization) || 1;
      const actor = resolveActor(actorId, orgId);
      const name = String(payload.name || '').trim();
      if (name.length < 2) throw new ApiError(400, 'Template name must be at least 2 characters.');
      if (state.templates.some((t) => t.organization === orgId && t.name.toLowerCase() === name.toLowerCase())) {
        throw new ApiError(400, 'A template with this name already exists in your organization.');
      }
      const now = new Date().toISOString();
      const tpl = {
        id: state.nextTemplateId++,
        organization: orgId,
        name,
        description: String(payload.description || '').trim(),
        default_priority: ['low', 'medium', 'high', 'critical'].includes(payload.default_priority)
          ? payload.default_priority
          : 'medium',
        default_status: String(payload.default_status || 'todo'),
        estimated_hours: payload.estimated_hours ? Number(payload.estimated_hours) : null,
        default_labels: Array.isArray(payload.default_labels) ? payload.default_labels : [],
        checklist_items: Array.isArray(payload.checklist_items) ? payload.checklist_items : [],
        subtasks: Array.isArray(payload.subtasks) ? payload.subtasks : [],
        default_assignee_rule: ['none', 'creator', 'project_manager'].includes(payload.default_assignee_rule)
          ? payload.default_assignee_rule
          : 'none',
        created_by: actor.id,
        created_at: now,
        updated_at: now,
      };
      state.templates.push(tpl);
      save();
      return tpl;
    },

    updateTemplate(tplId, payload = {}, actorId = null) {
      const tpl = state.templates.find((t) => t.id === Number(tplId));
      if (!tpl) throw new ApiError(404, 'Task template not found.');
      resolveActor(actorId, tpl.organization);
      for (const field of ['name', 'description', 'default_priority', 'default_status', 'default_assignee_rule']) {
        if (payload[field] !== undefined) tpl[field] = String(payload[field]).trim();
      }
      if (payload.estimated_hours !== undefined) {
        tpl.estimated_hours = payload.estimated_hours === '' || payload.estimated_hours === null ? null : Number(payload.estimated_hours);
      }
      for (const arrField of ['default_labels', 'checklist_items', 'subtasks']) {
        if (Array.isArray(payload[arrField])) tpl[arrField] = payload[arrField];
      }
      tpl.updated_at = new Date().toISOString();
      save();
      return tpl;
    },

    duplicateTemplate(tplId, actorId = null) {
      const tpl = state.templates.find((t) => t.id === Number(tplId));
      if (!tpl) throw new ApiError(404, 'Task template not found.');
      resolveActor(actorId, tpl.organization);
      return this.createTemplate(
        {
          ...tpl,
          name: `${tpl.name} (Copy ${Date.now().toString().slice(-3)})`,
        },
        actorId
      );
    },

    deleteTemplate(tplId, actorId = null) {
      const tpl = state.templates.find((t) => t.id === Number(tplId));
      if (!tpl) throw new ApiError(404, 'Task template not found.');
      resolveActor(actorId, tpl.organization);
      state.templates = state.templates.filter((t) => t.id !== tpl.id);
      save();
    },

    createTaskFromTemplate(tplId, payload = {}, actorId = null) {
      const tpl = state.templates.find((t) => t.id === Number(tplId));
      if (!tpl) throw new ApiError(404, 'Task template not found.');
      const actor = resolveActor(actorId, tpl.organization);
      const project = projectsStore.getRawProjectById(payload.project);
      if (!project) throw new ApiError(404, 'Selected project not found.');
      if (project.organization !== tpl.organization) {
        throw new ApiError(403, 'Project must belong to the same organization as the template.');
      }
      let assignee = payload.assignee || null;
      if (!assignee) {
        if (tpl.default_assignee_rule === 'creator') assignee = actor.id;
        else if (tpl.default_assignee_rule === 'project_manager') assignee = project.project_manager || null;
      }
      const created = tasksStore.createTask(
        {
          organization: tpl.organization,
          project: project.id,
          team: payload.team || project.team || null,
          title: payload.title || tpl.name,
          description: payload.description !== undefined ? payload.description : tpl.description,
          priority: payload.priority || tpl.default_priority,
          status: payload.status || tpl.default_status || 'todo',
          assignee,
          estimated_hours: payload.estimated_hours ?? tpl.estimated_hours,
          tag_names: tpl.default_labels || [],
          due_date: payload.due_date || null,
          start_date: payload.start_date || null,
        },
        actor.id
      );
      for (const itemTitle of tpl.checklist_items || []) {
        if (String(itemTitle).trim()) {
          this.addChecklistItem(created.id, { title: String(itemTitle).trim() }, actor.id);
        }
      }
      for (const subTitle of tpl.subtasks || []) {
        if (String(subTitle).trim()) {
          this.createSubtask(created.id, { title: String(subTitle).trim() }, actor.id);
        }
      }
      return created;
    },

    // -------- Automation Rules --------
    listAutomationRules(orgId, actorId = null) {
      const actor = resolveActor(actorId, orgId || null);
      const results = state.automationRules
        .filter((r) => r.organization === actor.organization)
        .map((r) => ({
          ...r,
          execution_count: state.executions.filter((e) => e.rule_id === r.id).length,
        }));
      return { count: results.length, results };
    },

    createAutomationRule(payload = {}, actorId = null) {
      const orgId = Number(payload.organization) || 1;
      const actor = requireAdmin(actorId, orgId);
      const name = String(payload.name || '').trim();
      if (name.length < 2) throw new ApiError(400, 'Rule name must be at least 2 characters.');
      const validTriggers = ['status_changed', 'task_assigned', 'due_approaching', 'task_overdue', 'priority_changed'];
      if (!validTriggers.includes(payload.trigger)) {
        throw new ApiError(400, 'Select a valid automation trigger.');
      }
      validateAutomationRulePayload(payload.conditions || [], payload.actions || []);
      const now = new Date().toISOString();
      const rule = {
        id: state.nextRuleId++,
        organization: orgId,
        name,
        description: String(payload.description || '').trim(),
        trigger: payload.trigger,
        conditions: payload.conditions || [],
        actions: payload.actions || [],
        is_enabled: payload.is_enabled !== false,
        created_by: actor.id,
        created_at: now,
        updated_at: now,
      };
      state.automationRules.unshift(rule);
      save();
      return { ...rule, execution_count: 0 };
    },

    updateAutomationRule(ruleId, payload = {}, actorId = null) {
      const rule = state.automationRules.find((r) => r.id === Number(ruleId));
      if (!rule) throw new ApiError(404, 'Automation rule not found.');
      requireAdmin(actorId, rule.organization);
      validateAutomationRulePayload(
        payload.conditions !== undefined ? payload.conditions : rule.conditions,
        payload.actions !== undefined ? payload.actions : rule.actions
      );
      if (payload.name !== undefined) rule.name = String(payload.name).trim();
      if (payload.description !== undefined) rule.description = String(payload.description).trim();
      if (payload.trigger !== undefined) rule.trigger = payload.trigger;
      if (payload.conditions !== undefined) rule.conditions = payload.conditions;
      if (payload.actions !== undefined) rule.actions = payload.actions;
      if (payload.is_enabled !== undefined) rule.is_enabled = Boolean(payload.is_enabled);
      rule.updated_at = new Date().toISOString();
      save();
      return rule;
    },

    toggleAutomationRule(ruleId, actorId = null) {
      const rule = state.automationRules.find((r) => r.id === Number(ruleId));
      if (!rule) throw new ApiError(404, 'Automation rule not found.');
      requireAdmin(actorId, rule.organization);
      rule.is_enabled = !rule.is_enabled;
      rule.updated_at = new Date().toISOString();
      save();
      return {
        ...rule,
        execution_count: state.executions.filter((e) => e.rule_id === rule.id).length,
      };
    },

    deleteAutomationRule(ruleId, actorId = null) {
      const rule = state.automationRules.find((r) => r.id === Number(ruleId));
      if (!rule) throw new ApiError(404, 'Automation rule not found.');
      requireAdmin(actorId, rule.organization);
      state.automationRules = state.automationRules.filter((r) => r.id !== rule.id);
      state.executions = state.executions.filter((e) => e.rule_id !== rule.id);
      save();
    },

    listAutomationExecutions(ruleId, actorId = null) {
      const rule = state.automationRules.find((r) => r.id === Number(ruleId));
      if (!rule) throw new ApiError(404, 'Automation rule not found.');
      resolveActor(actorId, rule.organization);
      const results = state.executions.filter((e) => e.rule_id === rule.id).slice(0, 100);
      return { results };
    },

    runAutomations,

    // -------- Time Tracking --------
    listTimeEntries(taskId, actorId = null) {
      const task = tasksStore.getTask(taskId);
      const actor = resolveActor(actorId, task.organization);
      const entries = state.timeEntries
        .filter((e) => e.task_id === task.id)
        .sort((a, b) => new Date(b.started_at) - new Date(a.started_at))
        .map((e) => {
          const emp = organizationsStore.getRawMembershipById(e.user_id);
          return { ...e, user_name: emp?.full_name || 'Member' };
        });
      const totalMinutes = entries.reduce((sum, e) => sum + (Number(e.duration_minutes) || 0), 0);
      const activeTimer = entries.find((e) => e.user_id === actor.id && e.is_running) || null;
      return {
        total_minutes: totalMinutes,
        total_hours: Number((totalMinutes / 60).toFixed(2)),
        estimated_hours: task.estimated_hours ?? null,
        active_timer: activeTimer,
        results: entries,
      };
    },

    addTimeEntry(taskId, payload = {}, actorId = null) {
      const task = tasksStore.getTask(taskId);
      const actor = resolveActor(actorId, task.organization);
      const durationMinutes = Math.round(Number(payload.duration_minutes));
      if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
        throw new ApiError(400, 'Duration must be greater than 0 minutes.');
      }
      const now = Date.now();
      const row = {
        id: state.nextTimeEntryId++,
        task_id: task.id,
        user_id: actor.id,
        started_at: new Date(now - durationMinutes * 60000).toISOString(),
        ended_at: new Date(now).toISOString(),
        duration_minutes: durationMinutes,
        accumulated_minutes: durationMinutes,
        note: String(payload.note || '').trim().slice(0, 255),
        is_running: false,
        is_paused: false,
        created_at: new Date(now).toISOString(),
      };
      state.timeEntries.unshift(row);
      recomputeTaskActualHours(task.id);
      if (typeof tasksStore.recordTaskActivity === 'function') {
        tasksStore.recordTaskActivity(task.id, 'time_logged', `Logged ${durationMinutes}m of work.`, actor.id);
      }
      save();
      return { ...row, user_name: actor.full_name };
    },

    startTimer(taskId, payload = {}, actorId = null) {
      const task = tasksStore.getTask(taskId);
      const actor = resolveActor(actorId, task.organization);
      const existing = state.timeEntries.find(
        (e) => e.task_id === task.id && e.user_id === actor.id && e.is_running
      );
      if (existing) {
        if (existing.is_paused) {
          existing.is_paused = false;
          existing.started_at = new Date().toISOString();
          save();
          return { ...existing, user_name: actor.full_name };
        }
        throw new ApiError(400, 'A timer is already running for you on this task.');
      }
      const now = new Date().toISOString();
      const row = {
        id: state.nextTimeEntryId++,
        task_id: task.id,
        user_id: actor.id,
        started_at: now,
        ended_at: null,
        duration_minutes: 0,
        accumulated_minutes: 0,
        note: String(payload.note || '').trim().slice(0, 255),
        is_running: true,
        is_paused: false,
        created_at: now,
      };
      state.timeEntries.unshift(row);
      save();
      return { ...row, user_name: actor.full_name };
    },

    pauseTimer(taskId, actorId = null) {
      const task = tasksStore.getTask(taskId);
      const actor = resolveActor(actorId, task.organization);
      const existing = state.timeEntries.find(
        (e) => e.task_id === task.id && e.user_id === actor.id && e.is_running
      );
      if (!existing) throw new ApiError(400, 'No active timer found for this task.');
      if (!existing.is_paused) {
        const delta = Math.max(1, Math.round((Date.now() - new Date(existing.started_at).getTime()) / 60000));
        existing.accumulated_minutes = (existing.accumulated_minutes || 0) + delta;
        existing.duration_minutes = existing.accumulated_minutes;
        existing.is_paused = true;
        recomputeTaskActualHours(task.id);
        save();
      }
      return { ...existing, user_name: actor.full_name };
    },

    stopTimer(taskId, actorId = null) {
      const task = tasksStore.getTask(taskId);
      const actor = resolveActor(actorId, task.organization);
      const existing = state.timeEntries.find(
        (e) => e.task_id === task.id && e.user_id === actor.id && e.is_running
      );
      if (!existing) throw new ApiError(400, 'No active timer found for this task.');
      const delta = existing.is_paused
        ? 0
        : Math.max(1, Math.round((Date.now() - new Date(existing.started_at).getTime()) / 60000));
      const total = (existing.accumulated_minutes || 0) + delta;
      existing.ended_at = new Date().toISOString();
      existing.duration_minutes = Math.max(1, total);
      existing.accumulated_minutes = existing.duration_minutes;
      existing.is_running = false;
      existing.is_paused = false;
      recomputeTaskActualHours(task.id);
      if (typeof tasksStore.recordTaskActivity === 'function') {
        tasksStore.recordTaskActivity(task.id, 'time_logged', `Tracked ${existing.duration_minutes}m via timer.`, actor.id);
      }
      save();
      return { ...existing, user_name: actor.full_name };
    },

    deleteTimeEntry(entryId, actorId = null) {
      const row = state.timeEntries.find((e) => e.id === Number(entryId));
      if (!row) throw new ApiError(404, 'Time entry not found.');
      const task = tasksStore.getTask(row.task_id);
      const actor = resolveActor(actorId, task.organization);
      if (actor.role !== 'organization_admin' && row.user_id !== actor.id) {
        throw new ApiError(403, 'You can only delete your own time entries.');
      }
      state.timeEntries = state.timeEntries.filter((e) => e.id !== row.id);
      recomputeTaskActualHours(row.task_id);
      save();
    },

    // -------- SLA & Reminders --------
    getSLA(taskId, actorId = null) {
      const task = tasksStore.getTask(taskId);
      resolveActor(actorId, task.organization);
      const sla = state.slas.find((s) => s.task_id === task.id);
      if (!sla) return { configured: false, calculation_basis: 'wall_clock' };
      return computeSLAState(sla);
    },

    upsertSLA(taskId, payload = {}, actorId = null) {
      const task = tasksStore.getTask(taskId);
      resolveActor(actorId, task.organization);
      const targetHours = Number(payload.target_hours);
      if (!Number.isFinite(targetHours) || targetHours <= 0) {
        throw new ApiError(400, 'SLA target duration must be greater than 0 hours.');
      }
      const reminderBefore = Math.max(0, Number(payload.reminder_hours_before ?? 4));
      const now = new Date();
      const dueAt = new Date(now.getTime() + targetHours * 3600000);
      let sla = state.slas.find((s) => s.task_id === task.id);
      if (sla) {
        sla.target_hours = targetHours;
        sla.reminder_hours_before = reminderBefore;
        sla.started_at = now.toISOString();
        sla.due_at = dueAt.toISOString();
        sla.escalation_enabled = payload.escalation_enabled !== false;
        sla.reminder_sent_at = null;
        sla.breach_notified_at = null;
        sla.updated_at = now.toISOString();
      } else {
        sla = {
          task_id: task.id,
          target_hours: targetHours,
          reminder_hours_before: reminderBefore,
          started_at: now.toISOString(),
          due_at: dueAt.toISOString(),
          escalation_enabled: payload.escalation_enabled !== false,
          reminder_sent_at: null,
          breach_notified_at: null,
          updated_at: now.toISOString(),
        };
        state.slas.push(sla);
      }
      save();
      return computeSLAState(sla);
    },
  };
}
