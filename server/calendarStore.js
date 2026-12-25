import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ApiError } from './organizationsStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_CALENDAR_FILE = path.resolve(__dirname, '..', 'data', 'calendar.store.json');

export const EVENT_TYPES = [
  'MEETING',
  'DEADLINE',
  'MILESTONE',
  'PERSONAL',
  'TEAM_EVENT',
  'COMPANY_EVENT',
  'HOLIDAY',
  'OTHER',
];

export const EVENT_STATUSES = ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];
export const EVENT_VISIBILITIES = ['PERSONAL', 'TEAM', 'PROJECT', 'ORGANIZATION'];
export const INVITATION_STATUSES = ['PENDING', 'ACCEPTED', 'DECLINED', 'TENTATIVE'];
export const RECURRENCE_FREQUENCIES = ['NONE', 'DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY', 'CUSTOM'];
export const REMINDER_TYPES = ['AT_TIME', '5_MIN', '15_MIN', '30_MIN', '1_HOUR', '1_DAY', 'CUSTOM'];

const REMINDER_OFFSETS_MS = {
  AT_TIME: 0,
  '5_MIN': 5 * 60000,
  '15_MIN': 15 * 60000,
  '30_MIN': 30 * 60000,
  '1_HOUR': 60 * 60000,
  '1_DAY': 24 * 60 * 60000,
};

function validateSafeUrl(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return trimmed;
    }
  } catch {
    // Fall through
  }
  throw new ApiError(400, 'Meeting URL must start with http:// or https://.', {
    meeting_link: 'Enter a valid http:// or https:// URL.',
  });
}

function parseIsoOrDate(raw, endOfDay = false) {
  if (!raw) return null;
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return new Date(`${str}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`);
  }
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function computeRemindAt(startIso, reminderType, customRemindAt = null) {
  if (reminderType === 'CUSTOM') {
    const d = parseIsoOrDate(customRemindAt);
    if (!d) {
      throw new ApiError(400, 'Custom reminder requires a valid date/time.');
    }
    return d.toISOString();
  }
  const start = parseIsoOrDate(startIso);
  if (!start) throw new ApiError(400, 'Invalid event start datetime.');
  const offset = REMINDER_OFFSETS_MS[reminderType] ?? REMINDER_OFFSETS_MS['15_MIN'];
  return new Date(start.getTime() - offset).toISOString();
}

function addMonthsUtc(date, months) {
  const next = new Date(date.getTime());
  const targetMonth = next.getUTCMonth() + months;
  const day = next.getUTCDate();
  next.setUTCDate(1);
  next.setUTCMonth(targetMonth);
  const maxDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  next.setUTCDate(Math.min(day, maxDay));
  return next;
}

function jsWeekdayToIso(jsDay) {
  // JS: 0=Sun..6=Sat -> Python/ISO: 0=Mon..6=Sun
  return (jsDay + 6) % 7;
}

export function expandOccurrences(event, rangeStart, rangeEnd, maxCap = 120) {
  const start = new Date(event.start_datetime);
  const end = new Date(event.end_datetime);
  const durationMs = Math.max(end.getTime() - start.getTime(), 0);
  const rule = event.recurrence_rule;

  if (!rule || !rule.frequency || rule.frequency === 'NONE') {
    if (end >= rangeStart && start <= rangeEnd) {
      return [
        {
          occurrence_id: String(event.id),
          start_datetime: start.toISOString(),
          end_datetime: end.toISOString(),
          is_recurring_instance: Boolean(event.series_parent),
          occurrence_date: start.toISOString().slice(0, 10),
        },
      ];
    }
    return [];
  }

  const excluded = new Set(rule.excluded_dates || []);
  const interval = Math.max(Number(rule.interval) || 1, 1);
  const ruleEnd = rule.end_date ? parseIsoOrDate(rule.end_date, true) : rangeEnd;
  const effectiveEnd = new Date(Math.min(rangeEnd.getTime(), ruleEnd.getTime()));
  const limit = Number(rule.occurrence_limit) > 0 ? Number(rule.occurrence_limit) : maxCap;
  const weekdays = Array.isArray(rule.weekdays)
    ? Array.from(new Set(rule.weekdays.map(Number).filter((d) => d >= 0 && d <= 6))).sort()
    : [];

  const results = [];
  let produced = 0;

  if ((rule.frequency === 'WEEKLY' || rule.frequency === 'CUSTOM') && weekdays.length > 0) {
    const startIsoDay = jsWeekdayToIso(start.getUTCDay());
    let weekStart = new Date(start.getTime() - startIsoDay * 86400000);
    while (weekStart <= effectiveEnd && produced < limit && results.length < maxCap) {
      for (const wd of weekdays) {
        const candidate = new Date(weekStart.getTime() + wd * 86400000);
        candidate.setUTCHours(
          start.getUTCHours(),
          start.getUTCMinutes(),
          start.getUTCSeconds(),
          start.getUTCMilliseconds()
        );
        if (candidate < start) continue;
        if (candidate > effectiveEnd || produced >= limit) break;
        produced += 1;
        const dateKey = candidate.toISOString().slice(0, 10);
        const occEnd = new Date(candidate.getTime() + durationMs);
        if (!excluded.has(dateKey) && occEnd >= rangeStart && candidate <= rangeEnd) {
          results.push({
            occurrence_id: `${event.id}_${dateKey}`,
            start_datetime: candidate.toISOString(),
            end_datetime: occEnd.toISOString(),
            is_recurring_instance: true,
            occurrence_date: dateKey,
          });
        }
      }
      weekStart = new Date(weekStart.getTime() + interval * 7 * 86400000);
    }
    return results;
  }

  let cursor = new Date(start.getTime());
  while (cursor <= effectiveEnd && produced < limit && results.length < maxCap) {
    produced += 1;
    const dateKey = cursor.toISOString().slice(0, 10);
    const occEnd = new Date(cursor.getTime() + durationMs);
    if (!excluded.has(dateKey) && occEnd >= rangeStart && cursor <= rangeEnd) {
      results.push({
        occurrence_id: `${event.id}_${dateKey}`,
        start_datetime: cursor.toISOString(),
        end_datetime: occEnd.toISOString(),
        is_recurring_instance: true,
        occurrence_date: dateKey,
      });
    }
    if (rule.frequency === 'DAILY') {
      cursor = new Date(cursor.getTime() + interval * 86400000);
    } else if (rule.frequency === 'WEEKLY') {
      cursor = new Date(cursor.getTime() + interval * 7 * 86400000);
    } else if (rule.frequency === 'MONTHLY') {
      cursor = addMonthsUtc(cursor, interval);
    } else if (rule.frequency === 'YEARLY') {
      cursor = addMonthsUtc(cursor, 12 * interval);
    } else {
      cursor = new Date(cursor.getTime() + interval * 86400000);
    }
  }
  return results;
}

function buildSeedState(organizationsStore, teamsStore, projectsStore) {
  const orgsData = organizationsStore.listOrganizations();
  const primaryOrg =
    orgsData.results.find((o) => o.id === 1) || orgsData.results[orgsData.results.length - 1];
  if (!primaryOrg) {
    return {
      nextEventId: 1,
      nextParticipantId: 1,
      nextReminderId: 1,
      events: [],
      participants: [],
      reminders: [],
    };
  }

  const members = organizationsStore.getRawMembersByOrganization(primaryOrg.id);
  const byCode = (code) => members.find((m) => m.employee_id === code)?.id || null;
  const alex = byCode('TF-1001') || members[0]?.id;
  const priya = byCode('TF-1002') || members[1]?.id;
  const marcus = byCode('TF-1003') || members[2]?.id;
  const elena = byCode('TF-1004') || members[3]?.id;
  const rohan = byCode('TF-1007') || members[6]?.id;

  const teams = teamsStore.getRawTeamsByOrganization(primaryOrg.id);
  const projects = projectsStore.getRawProjectsByOrganization(primaryOrg.id);
  const team1 = teams[0] || null;
  const proj1 = projects[0] || null;

  const base = new Date();
  const dayOffsetIso = (days, hour, minute = 0) => {
    const d = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + days, hour, minute, 0));
    return d.toISOString();
  };
  const now = new Date().toISOString();

  const events = [
    {
      id: 1,
      organization: primaryOrg.id,
      title: 'Weekly Engineering Standup',
      description: 'Cross-team sync on sprint velocity, open blockers, and upcoming releases.',
      agenda: '1. Sprint highlights\n2. Blockers review\n3. Deployment readiness',
      event_type: 'MEETING',
      start_datetime: dayOffsetIso(0, 10, 0),
      end_datetime: dayOffsetIso(0, 10, 45),
      all_day: false,
      timezone: 'UTC',
      location: 'Conf Room B',
      meeting_link: 'https://meet.example.com/teamflow-standup',
      created_by: alex,
      visibility: 'TEAM',
      status: 'SCHEDULED',
      related_project: proj1?.id || null,
      related_team: team1?.id || null,
      recurrence_rule: {
        frequency: 'WEEKLY',
        interval: 1,
        weekdays: [jsWeekdayToIso(base.getUTCDay())],
        end_date: null,
        occurrence_limit: 12,
        excluded_dates: [],
      },
      series_parent: null,
      original_occurrence_date: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: 2,
      organization: primaryOrg.id,
      title: 'Q1 Product Roadmap Review',
      description: 'Align product, design, and engineering leads on upcoming quarterly milestones.',
      agenda: '1. Milestone health\n2. Resource balance\n3. Risk mitigation',
      event_type: 'MEETING',
      start_datetime: dayOffsetIso(1, 14, 0),
      end_datetime: dayOffsetIso(1, 15, 30),
      all_day: false,
      timezone: 'UTC',
      location: 'Executive Room',
      meeting_link: 'https://meet.example.com/roadmap-q1',
      created_by: rohan || alex,
      visibility: 'PROJECT',
      status: 'SCHEDULED',
      related_project: proj1?.id || null,
      related_team: null,
      recurrence_rule: null,
      series_parent: null,
      original_occurrence_date: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: 3,
      organization: primaryOrg.id,
      title: 'Deep Focus: Architecture Notes',
      description: 'Dedicated personal block to finalize calendar recurrence documentation.',
      agenda: '',
      event_type: 'PERSONAL',
      start_datetime: dayOffsetIso(2, 9, 0),
      end_datetime: dayOffsetIso(2, 11, 0),
      all_day: false,
      timezone: 'UTC',
      location: 'Desk',
      meeting_link: '',
      created_by: alex,
      visibility: 'PERSONAL',
      status: 'SCHEDULED',
      related_project: null,
      related_team: null,
      recurrence_rule: null,
      series_parent: null,
      original_occurrence_date: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: 4,
      organization: primaryOrg.id,
      title: 'Company All-Hands & Town Hall',
      description: 'Quarterly leadership update covering org growth, product wins, and live Q&A.',
      agenda: '1. Company metrics\n2. Team spotlights\n3. Open Q&A',
      event_type: 'COMPANY_EVENT',
      start_datetime: dayOffsetIso(4, 16, 0),
      end_datetime: dayOffsetIso(4, 17, 0),
      all_day: false,
      timezone: 'UTC',
      location: 'Main Auditorium',
      meeting_link: 'https://meet.example.com/all-hands',
      created_by: alex,
      visibility: 'ORGANIZATION',
      status: 'SCHEDULED',
      related_project: null,
      related_team: null,
      recurrence_rule: null,
      series_parent: null,
      original_occurrence_date: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: 5,
      organization: primaryOrg.id,
      title: 'New Year Company Holiday',
      description: 'All TeamFlow offices closed.',
      agenda: '',
      event_type: 'HOLIDAY',
      start_datetime: `${base.getUTCFullYear() + 1}-01-01T00:00:00.000Z`,
      end_datetime: `${base.getUTCFullYear() + 1}-01-01T23:59:59.000Z`,
      all_day: true,
      timezone: 'UTC',
      location: 'Organization-wide',
      meeting_link: '',
      created_by: alex,
      visibility: 'ORGANIZATION',
      status: 'SCHEDULED',
      related_project: null,
      related_team: null,
      recurrence_rule: null,
      series_parent: null,
      original_occurrence_date: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: 6,
      organization: primaryOrg.id,
      title: 'Design System Critique',
      description: 'Past review covering calendar color tokens, responsive grid spacing, and contrast.',
      agenda: '1. Month view density\n2. Event modal hierarchy',
      event_type: 'MEETING',
      start_datetime: dayOffsetIso(-3, 13, 0),
      end_datetime: dayOffsetIso(-3, 14, 0),
      all_day: false,
      timezone: 'UTC',
      location: 'Studio Room',
      meeting_link: '',
      created_by: elena || alex,
      visibility: 'TEAM',
      status: 'COMPLETED',
      related_project: proj1?.id || null,
      related_team: team1?.id || null,
      recurrence_rule: null,
      series_parent: null,
      original_occurrence_date: null,
      created_at: now,
      updated_at: now,
    },
  ];

  let pId = 1;
  const participants = [];
  const addPart = (eventId, memberId, isOrg = false, status = 'PENDING') => {
    if (!memberId) return;
    participants.push({
      id: pId++,
      event: eventId,
      organization_membership: memberId,
      invitation_status: isOrg ? 'ACCEPTED' : status,
      response_at: isOrg || status !== 'PENDING' ? now : null,
      is_organizer: isOrg,
      created_at: now,
    });
  };

  addPart(1, alex, true);
  addPart(1, priya, false, 'ACCEPTED');
  addPart(1, marcus, false, 'ACCEPTED');
  addPart(2, rohan || alex, true);
  addPart(2, alex, false, 'PENDING');
  addPart(2, elena, false, 'TENTATIVE');
  addPart(3, alex, true);
  addPart(4, alex, true);
  addPart(4, priya, false, 'ACCEPTED');
  addPart(4, marcus, false, 'PENDING');
  addPart(6, elena || alex, true);
  addPart(6, alex, false, 'ACCEPTED');

  const reminders = alex
    ? [
        {
          id: 1,
          event: 1,
          organization_membership: alex,
          reminder_type: '15_MIN',
          remind_at: computeRemindAt(events[0].start_datetime, '15_MIN'),
          is_sent: false,
          sent_at: null,
          created_at: now,
        },
      ]
    : [];

  return {
    nextEventId: events.length + 1,
    nextParticipantId: pId,
    nextReminderId: reminders.length + 1,
    events,
    participants,
    reminders,
  };
}

export function createCalendarStore(
  organizationsStore,
  teamsStore,
  projectsStore,
  tasksStore,
  { filePath = DEFAULT_CALENDAR_FILE, persist = true } = {}
) {
  let state;

  function load() {
    if (persist && fs.existsSync(filePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (parsed && Array.isArray(parsed.events)) return parsed;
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

  function memberSummary(memberId) {
    const m = organizationsStore.getRawMembershipById(memberId);
    if (!m) return null;
    return {
      id: m.id,
      employee_id: m.employee_id,
      full_name: m.full_name,
      email: m.email,
      job_title: m.job_title,
      department: m.department,
      role: m.role,
    };
  }

  function resolveActor(actorId, orgId = null) {
    const num = Number(actorId);
    if (Number.isFinite(num) && num > 0) {
      const m = organizationsStore.getRawMembershipById(num);
      if (!m) throw new ApiError(403, 'Acting member not found.');
      if (orgId != null && m.organization !== Number(orgId)) {
        throw new ApiError(403, 'Cross-organization calendar access is forbidden.');
      }
      return m;
    }
    const targetOrg = orgId != null ? Number(orgId) : 1;
    const members = organizationsStore.getRawMembersByOrganization(targetOrg);
    if (!members.length) throw new ApiError(403, 'No active organization membership.');
    return members[0];
  }

  function getEventOrThrow(eventId) {
    const ev = state.events.find((e) => e.id === Number(eventId));
    if (!ev) throw new ApiError(404, 'Calendar event not found.');
    return ev;
  }

  function canView(event, actor) {
    if (actor.organization !== event.organization) return false;
    if (event.visibility === 'ORGANIZATION') return true;
    if (event.created_by === actor.id) return true;
    if (actor.role === 'organization_admin') return true;
    if (
      state.participants.some(
        (p) => p.event === event.id && p.organization_membership === actor.id
      )
    ) {
      return true;
    }
    if (event.visibility === 'TEAM' && event.related_team) {
      try {
        const tm = teamsStore.listMembers(event.related_team);
        return (tm.results || []).some((m) => m.organization_membership === actor.id);
      } catch {
        return false;
      }
    }
    if (event.visibility === 'PROJECT' && event.related_project) {
      try {
        const pm = projectsStore.listMembers(event.related_project);
        return (pm.results || []).some((m) => m.organization_membership === actor.id);
      } catch {
        return false;
      }
    }
    return false;
  }

  function assertCanManage(event, actor) {
    if (actor.organization !== event.organization) {
      throw new ApiError(403, 'Cross-organization calendar access is forbidden.');
    }
    if (event.created_by === actor.id || actor.role === 'organization_admin') return;
    if (
      event.visibility === 'TEAM' &&
      (actor.role === 'team_leader' || actor.role === 'project_manager')
    ) {
      return;
    }
    if (event.visibility === 'PROJECT' && actor.role === 'project_manager') return;
    const isOrganizer = state.participants.some(
      (p) => p.event === event.id && p.organization_membership === actor.id && p.is_organizer
    );
    if (!isOrganizer) {
      throw new ApiError(403, 'Only the organizer or an authorized manager can modify this event.');
    }
  }

  function enrichParticipant(p) {
    return {
      ...p,
      member: memberSummary(p.organization_membership),
    };
  }

  function enrichEvent(event) {
    const parts = state.participants
      .filter((p) => p.event === event.id)
      .map(enrichParticipant);
    const rems = state.reminders.filter((r) => r.event === event.id);
    const proj = event.related_project ? projectsStore.getRawProjectById(event.related_project) : null;
    const team = event.related_team ? teamsStore.getRawTeamById(event.related_team) : null;

    return {
      ...event,
      source_type: 'EVENT',
      created_by_detail: event.created_by ? memberSummary(event.created_by) : null,
      related_project_detail: proj
        ? { id: proj.id, name: proj.name, project_key: proj.project_key }
        : null,
      related_team_detail: team
        ? { id: team.id, name: team.name, department: team.department }
        : null,
      participants: parts,
      participant_counts: {
        total: parts.length,
        accepted: parts.filter((p) => p.invitation_status === 'ACCEPTED').length,
        declined: parts.filter((p) => p.invitation_status === 'DECLINED').length,
        tentative: parts.filter((p) => p.invitation_status === 'TENTATIVE').length,
        pending: parts.filter((p) => p.invitation_status === 'PENDING').length,
      },
      reminders: rems,
    };
  }

  function projectIntegrations(orgId, rangeStart, rangeEnd, { projectId = null, teamId = null, assigneeId = null } = {}) {
    const items = [];
    const startStr = rangeStart.toISOString().slice(0, 10);
    const endStr = rangeEnd.toISOString().slice(0, 10);
    const todayStr = new Date().toISOString().slice(0, 10);

    try {
      const taskPage = tasksStore.listTasks({
        organization: orgId,
        project: projectId || undefined,
        team: teamId || undefined,
        assignee: assigneeId || undefined,
        pageSize: 50,
      });
      for (const t of taskPage.results || []) {
        if (!t.due_date || t.due_date < startStr || t.due_date > endStr) continue;
        const isOverdue = t.due_date < todayStr && t.status !== 'done' && t.status !== 'cancelled';
        items.push({
          id: `task-${t.id}`,
          source_type: 'TASK',
          source_id: t.id,
          title: `${t.task_key}: ${t.title}`,
          description: t.description || '',
          event_type: 'DEADLINE',
          status:
            t.status === 'done'
              ? 'COMPLETED'
              : t.status === 'cancelled'
                ? 'CANCELLED'
                : 'SCHEDULED',
          is_overdue: isOverdue,
          start_datetime: `${t.due_date}T00:00:00.000Z`,
          end_datetime: `${t.due_date}T23:59:59.000Z`,
          all_day: true,
          related_project: t.project,
          related_team: t.team,
          link_url: `/tasks/${t.id}`,
        });
      }
    } catch {
      // Optional task integration
    }

    try {
      const msPage = projectsStore.listAllMilestones(orgId);
      for (const ms of msPage.results || []) {
        if (!ms.due_date || ms.due_date < startStr || ms.due_date > endStr) continue;
        if (projectId && Number(ms.project) !== Number(projectId)) continue;
        items.push({
          id: `milestone-${ms.id}`,
          source_type: 'MILESTONE',
          source_id: ms.id,
          title: `Milestone: ${ms.title}`,
          description: ms.description || '',
          event_type: 'MILESTONE',
          status: ms.status === 'completed' ? 'COMPLETED' : 'SCHEDULED',
          start_datetime: `${ms.due_date}T00:00:00.000Z`,
          end_datetime: `${ms.due_date}T23:59:59.000Z`,
          all_day: true,
          related_project: ms.project,
          related_team: null,
          link_url: `/projects/${ms.project}/milestones`,
        });
      }
    } catch {
      // Optional milestone integration
    }

    return items;
  }

  state = load();

  return {
    listEvents(params = {}, actorId = null, { onlyMeetings = false, scope = null } = {}) {
      const actor = resolveActor(actorId, params.organization || null);
      const now = new Date();
      const rangeStart =
        parseIsoOrDate(params.start) || new Date(now.getTime() - 45 * 86400000);
      const rangeEnd =
        parseIsoOrDate(params.end, true) || new Date(now.getTime() + 90 * 86400000);

      let events = state.events.filter((ev) => canView(ev, actor));
      if (onlyMeetings) {
        events = events.filter((ev) => ev.event_type === 'MEETING');
      }
      if (scope === 'my') {
        events = events.filter(
          (ev) =>
            ev.created_by === actor.id ||
            state.participants.some(
              (p) => p.event === ev.id && p.organization_membership === actor.id
            )
        );
      } else if (scope === 'team') {
        events = events.filter((ev) => ev.visibility === 'TEAM' || Boolean(ev.related_team));
      } else if (scope === 'project') {
        events = events.filter((ev) => ev.visibility === 'PROJECT' || Boolean(ev.related_project));
      } else if (scope === 'organization') {
        events = events.filter((ev) => ev.visibility === 'ORGANIZATION');
      }

      if (params.type && EVENT_TYPES.includes(String(params.type).toUpperCase())) {
        const t = String(params.type).toUpperCase();
        events = events.filter((ev) => ev.event_type === t);
      }
      if (params.status && EVENT_STATUSES.includes(String(params.status).toUpperCase())) {
        const st = String(params.status).toUpperCase();
        events = events.filter((ev) => ev.status === st);
      }
      if (params.team_id) {
        events = events.filter((ev) => Number(ev.related_team) === Number(params.team_id));
      }
      if (params.project_id) {
        events = events.filter((ev) => Number(ev.related_project) === Number(params.project_id));
      }

      if (onlyMeetings) {
        const results = events
          .sort((a, b) => a.start_datetime.localeCompare(b.start_datetime))
          .map(enrichEvent);
        return { count: results.length, results };
      }

      const items = [];
      for (const ev of events) {
        const occs = expandOccurrences(ev, rangeStart, rangeEnd);
        for (const occ of occs) {
          items.push({
            ...enrichEvent(ev),
            ...occ,
          });
        }
      }

      const includeIntegrations =
        params.include_integrations !== 'false' && scope !== 'organization';
      if (includeIntegrations) {
        const projected = projectIntegrations(actor.organization, rangeStart, rangeEnd, {
          projectId: params.project_id || null,
          teamId: params.team_id || null,
          assigneeId: scope === 'my' ? actor.id : null,
        });
        items.push(...projected);
      }

      items.sort((a, b) => String(a.start_datetime).localeCompare(String(b.start_datetime)));
      return { count: items.length, results: items };
    },

    getEvent(eventId, actorId = null) {
      const ev = getEventOrThrow(eventId);
      const actor = resolveActor(actorId, ev.organization);
      if (!canView(ev, actor)) {
        throw new ApiError(403, 'You do not have permission to view this event.');
      }
      return enrichEvent(ev);
    },

    createEvent(payload = {}, actorId = null, { forceMeeting = false } = {}) {
      const actor = resolveActor(actorId, payload.organization || null);
      const title = String(payload.title || '').trim();
      if (!title) {
        throw new ApiError(400, 'Event title is required.', { title: 'Enter an event title.' });
      }
      const start = parseIsoOrDate(payload.start_datetime);
      const end = parseIsoOrDate(payload.end_datetime);
      if (!start || !end) {
        throw new ApiError(400, 'Valid start and end date/times are required.');
      }
      if (end <= start) {
        throw new ApiError(400, 'End date/time must be later than start date/time.', {
          end_datetime: 'End must be after start.',
        });
      }

      const eventType = forceMeeting
        ? 'MEETING'
        : EVENT_TYPES.includes(String(payload.event_type || '').toUpperCase())
          ? String(payload.event_type).toUpperCase()
          : 'PERSONAL';
      const visibility = EVENT_VISIBILITIES.includes(String(payload.visibility || '').toUpperCase())
        ? String(payload.visibility).toUpperCase()
        : 'PERSONAL';
      const status = EVENT_STATUSES.includes(String(payload.status || '').toUpperCase())
        ? String(payload.status).toUpperCase()
        : 'SCHEDULED';
      const meetingLink = validateSafeUrl(payload.meeting_link || '');

      let relatedProject = null;
      if (payload.related_project) {
        const proj = projectsStore.getRawProjectById(Number(payload.related_project));
        if (!proj || proj.organization !== actor.organization) {
          throw new ApiError(400, 'Project not found in the active organization.');
        }
        relatedProject = proj.id;
      }

      let relatedTeam = null;
      if (payload.related_team) {
        const team = teamsStore.getRawTeamById(Number(payload.related_team));
        if (!team || team.organization !== actor.organization) {
          throw new ApiError(400, 'Team not found in the active organization.');
        }
        relatedTeam = team.id;
      }

      let recurrenceRule = null;
      if (
        payload.recurrence &&
        RECURRENCE_FREQUENCIES.includes(String(payload.recurrence.frequency || '').toUpperCase()) &&
        String(payload.recurrence.frequency).toUpperCase() !== 'NONE'
      ) {
        recurrenceRule = {
          frequency: String(payload.recurrence.frequency).toUpperCase(),
          interval: Math.max(Number(payload.recurrence.interval) || 1, 1),
          weekdays: Array.isArray(payload.recurrence.weekdays)
            ? payload.recurrence.weekdays.map(Number).filter((d) => d >= 0 && d <= 6)
            : [],
          end_date: payload.recurrence.end_date || null,
          occurrence_limit: payload.recurrence.occurrence_limit
            ? Number(payload.recurrence.occurrence_limit)
            : null,
          excluded_dates: [],
        };
      }

      const now = new Date().toISOString();
      const ev = {
        id: state.nextEventId++,
        organization: actor.organization,
        title,
        description: String(payload.description || '').trim(),
        agenda: String(payload.agenda || '').trim(),
        event_type: eventType,
        start_datetime: start.toISOString(),
        end_datetime: end.toISOString(),
        all_day: Boolean(payload.all_day),
        timezone: String(payload.timezone || 'UTC').trim() || 'UTC',
        location: String(payload.location || '').trim(),
        meeting_link: meetingLink,
        created_by: actor.id,
        visibility,
        status,
        related_project: relatedProject,
        related_team: relatedTeam,
        recurrence_rule: recurrenceRule,
        series_parent: null,
        original_occurrence_date: null,
        created_at: now,
        updated_at: now,
      };
      state.events.push(ev);

      state.participants.push({
        id: state.nextParticipantId++,
        event: ev.id,
        organization_membership: actor.id,
        invitation_status: 'ACCEPTED',
        response_at: now,
        is_organizer: true,
        created_at: now,
      });

      const inviteIds = new Set(
        Array.isArray(payload.participant_ids)
          ? payload.participant_ids.map(Number).filter((n) => n > 0)
          : []
      );
      if (payload.invite_team_id) {
        try {
          const teamMembers = teamsStore.listMembers(Number(payload.invite_team_id));
          for (const tm of teamMembers.results || []) {
            inviteIds.add(tm.organization_membership);
          }
        } catch {
          // Ignore invalid team invite
        }
      }
      for (const mid of inviteIds) {
        if (mid === actor.id) continue;
        const m = organizationsStore.getRawMembershipById(mid);
        if (!m || m.organization !== actor.organization) continue;
        state.participants.push({
          id: state.nextParticipantId++,
          event: ev.id,
          organization_membership: mid,
          invitation_status: 'PENDING',
          response_at: null,
          is_organizer: false,
          created_at: now,
        });
      }

      if (payload.reminder_type && REMINDER_TYPES.includes(payload.reminder_type)) {
        const remindAt = computeRemindAt(
          ev.start_datetime,
          payload.reminder_type,
          payload.custom_remind_at
        );
        state.reminders.push({
          id: state.nextReminderId++,
          event: ev.id,
          organization_membership: actor.id,
          reminder_type: payload.reminder_type,
          remind_at: remindAt,
          is_sent: false,
          sent_at: null,
          created_at: now,
        });
      }

      save();
      return enrichEvent(ev);
    },

    updateEvent(eventId, payload = {}, actorId = null) {
      const ev = getEventOrThrow(eventId);
      const actor = resolveActor(actorId, ev.organization);
      assertCanManage(ev, actor);

      const nextStart =
        payload.start_datetime !== undefined
          ? parseIsoOrDate(payload.start_datetime)
          : new Date(ev.start_datetime);
      const nextEnd =
        payload.end_datetime !== undefined
          ? parseIsoOrDate(payload.end_datetime)
          : new Date(ev.end_datetime);
      if (!nextStart || !nextEnd || nextEnd <= nextStart) {
        throw new ApiError(400, 'End date/time must be later than start date/time.');
      }

      if (payload.edit_scope === 'this' && ev.recurrence_rule && payload.occurrence_date) {
        const occDate = String(payload.occurrence_date);
        const excluded = new Set(ev.recurrence_rule.excluded_dates || []);
        excluded.add(occDate);
        ev.recurrence_rule.excluded_dates = Array.from(excluded).sort();
        const now = new Date().toISOString();
        const exceptionEv = {
          ...ev,
          id: state.nextEventId++,
          title: payload.title !== undefined ? String(payload.title).trim() : ev.title,
          description: payload.description !== undefined ? String(payload.description).trim() : ev.description,
          start_datetime: nextStart.toISOString(),
          end_datetime: nextEnd.toISOString(),
          recurrence_rule: null,
          series_parent: ev.id,
          original_occurrence_date: occDate,
          created_at: now,
          updated_at: now,
        };
        state.events.push(exceptionEv);
        save();
        return enrichEvent(exceptionEv);
      }

      if (payload.edit_scope === 'following' && ev.recurrence_rule && payload.occurrence_date) {
        const occDate = String(payload.occurrence_date);
        const prevDay = new Date(`${occDate}T00:00:00.000Z`);
        prevDay.setUTCDate(prevDay.getUTCDate() - 1);
        ev.recurrence_rule.end_date = prevDay.toISOString().slice(0, 10);
        ev.updated_at = new Date().toISOString();
        const now = new Date().toISOString();
        const splitEv = {
          ...ev,
          id: state.nextEventId++,
          title: payload.title !== undefined ? String(payload.title).trim() : ev.title,
          description: payload.description !== undefined ? String(payload.description).trim() : ev.description,
          start_datetime: nextStart.toISOString(),
          end_datetime: nextEnd.toISOString(),
          recurrence_rule: {
            ...ev.recurrence_rule,
            end_date: null,
            excluded_dates: [],
          },
          series_parent: ev.id,
          original_occurrence_date: occDate,
          created_at: now,
          updated_at: now,
        };
        state.events.push(splitEv);
        save();
        return enrichEvent(splitEv);
      }

      if (payload.title !== undefined) {
        const t = String(payload.title).trim();
        if (!t) throw new ApiError(400, 'Event title cannot be empty.');
        ev.title = t;
      }
      if (payload.description !== undefined) ev.description = String(payload.description).trim();
      if (payload.agenda !== undefined) ev.agenda = String(payload.agenda).trim();
      if (payload.location !== undefined) ev.location = String(payload.location).trim();
      if (payload.meeting_link !== undefined) ev.meeting_link = validateSafeUrl(payload.meeting_link);
      if (payload.all_day !== undefined) ev.all_day = Boolean(payload.all_day);
      if (payload.timezone !== undefined) ev.timezone = String(payload.timezone).trim() || 'UTC';
      if (payload.event_type && EVENT_TYPES.includes(String(payload.event_type).toUpperCase())) {
        ev.event_type = String(payload.event_type).toUpperCase();
      }
      if (payload.visibility && EVENT_VISIBILITIES.includes(String(payload.visibility).toUpperCase())) {
        ev.visibility = String(payload.visibility).toUpperCase();
      }
      if (payload.status && EVENT_STATUSES.includes(String(payload.status).toUpperCase())) {
        ev.status = String(payload.status).toUpperCase();
      }
      if (payload.related_project !== undefined) {
        if (!payload.related_project) {
          ev.related_project = null;
        } else {
          const proj = projectsStore.getRawProjectById(Number(payload.related_project));
          if (!proj || proj.organization !== ev.organization) {
            throw new ApiError(400, 'Project not found in the active organization.');
          }
          ev.related_project = proj.id;
        }
      }
      if (payload.related_team !== undefined) {
        if (!payload.related_team) {
          ev.related_team = null;
        } else {
          const team = teamsStore.getRawTeamById(Number(payload.related_team));
          if (!team || team.organization !== ev.organization) {
            throw new ApiError(400, 'Team not found in the active organization.');
          }
          ev.related_team = team.id;
        }
      }
      ev.start_datetime = nextStart.toISOString();
      ev.end_datetime = nextEnd.toISOString();
      ev.updated_at = new Date().toISOString();
      save();
      return enrichEvent(ev);
    },

    deleteEvent(eventId, actorId = null) {
      const ev = getEventOrThrow(eventId);
      const actor = resolveActor(actorId, ev.organization);
      assertCanManage(ev, actor);
      state.events = state.events.filter((e) => e.id !== ev.id);
      state.participants = state.participants.filter((p) => p.event !== ev.id);
      state.reminders = state.reminders.filter((r) => r.event !== ev.id);
      save();
    },

    listParticipants(eventId, actorId = null) {
      const ev = getEventOrThrow(eventId);
      const actor = resolveActor(actorId, ev.organization);
      if (!canView(ev, actor)) throw new ApiError(403, 'Access denied.');
      const results = state.participants.filter((p) => p.event === ev.id).map(enrichParticipant);
      return { count: results.length, results };
    },

    addParticipant(eventId, payload = {}, actorId = null) {
      const ev = getEventOrThrow(eventId);
      const actor = resolveActor(actorId, ev.organization);
      assertCanManage(ev, actor);
      const memberId = Number(payload.organization_membership);
      const member = organizationsStore.getRawMembershipById(memberId);
      if (!member || member.organization !== ev.organization) {
        throw new ApiError(400, 'Participant must belong to the same organization.');
      }
      const existing = state.participants.find(
        (p) => p.event === ev.id && p.organization_membership === memberId
      );
      if (existing) return enrichParticipant(existing);
      const created = {
        id: state.nextParticipantId++,
        event: ev.id,
        organization_membership: memberId,
        invitation_status: 'PENDING',
        response_at: null,
        is_organizer: false,
        created_at: new Date().toISOString(),
      };
      state.participants.push(created);
      save();
      return enrichParticipant(created);
    },

    updateParticipant(eventId, participantId, payload = {}, actorId = null) {
      const ev = getEventOrThrow(eventId);
      const actor = resolveActor(actorId, ev.organization);
      const part = state.participants.find(
        (p) => p.id === Number(participantId) && p.event === ev.id
      );
      if (!part) throw new ApiError(404, 'Participant not found.');
      if (part.organization_membership !== actor.id) {
        assertCanManage(ev, actor);
      }
      const nextStatus = String(payload.invitation_status || '').toUpperCase();
      if (!INVITATION_STATUSES.includes(nextStatus)) {
        throw new ApiError(400, 'Invalid invitation status.');
      }
      part.invitation_status = nextStatus;
      part.response_at = new Date().toISOString();
      save();
      return enrichParticipant(part);
    },

    removeParticipant(eventId, participantId, actorId = null) {
      const ev = getEventOrThrow(eventId);
      const actor = resolveActor(actorId, ev.organization);
      assertCanManage(ev, actor);
      state.participants = state.participants.filter(
        (p) => !(p.id === Number(participantId) && p.event === ev.id)
      );
      save();
    },

    respondToMeeting(eventId, status, actorId = null) {
      const ev = getEventOrThrow(eventId);
      const actor = resolveActor(actorId, ev.organization);
      if (!canView(ev, actor)) throw new ApiError(403, 'Access denied.');
      const now = new Date().toISOString();
      let part = state.participants.find(
        (p) => p.event === ev.id && p.organization_membership === actor.id
      );
      if (!part) {
        part = {
          id: state.nextParticipantId++,
          event: ev.id,
          organization_membership: actor.id,
          invitation_status: status,
          response_at: now,
          is_organizer: false,
          created_at: now,
        };
        state.participants.push(part);
      } else {
        part.invitation_status = status;
        part.response_at = now;
      }
      save();
      return enrichParticipant(part);
    },

    listReminders(actorId = null) {
      const actor = resolveActor(actorId);
      const results = state.reminders
        .filter((r) => r.organization_membership === actor.id)
        .map((r) => ({
          ...r,
          event_title: state.events.find((e) => e.id === r.event)?.title || 'Event',
        }));
      return { count: results.length, results };
    },

    createReminder(payload = {}, actorId = null) {
      const ev = getEventOrThrow(payload.event);
      const actor = resolveActor(actorId, ev.organization);
      if (!canView(ev, actor)) throw new ApiError(403, 'Access denied.');
      const reminderType = REMINDER_TYPES.includes(payload.reminder_type)
        ? payload.reminder_type
        : '15_MIN';
      const remindAt = computeRemindAt(ev.start_datetime, reminderType, payload.remind_at);
      const existing = state.reminders.find(
        (r) =>
          r.event === ev.id &&
          r.organization_membership === actor.id &&
          r.remind_at === remindAt
      );
      if (existing) return existing;
      const rem = {
        id: state.nextReminderId++,
        event: ev.id,
        organization_membership: actor.id,
        reminder_type: reminderType,
        remind_at: remindAt,
        is_sent: false,
        sent_at: null,
        created_at: new Date().toISOString(),
      };
      state.reminders.push(rem);
      save();
      return rem;
    },

    updateReminder(reminderId, payload = {}, actorId = null) {
      const actor = resolveActor(actorId);
      const rem = state.reminders.find(
        (r) => r.id === Number(reminderId) && r.organization_membership === actor.id
      );
      if (!rem) throw new ApiError(404, 'Reminder not found.');
      const ev = getEventOrThrow(rem.event);
      if (payload.reminder_type && REMINDER_TYPES.includes(payload.reminder_type)) {
        rem.reminder_type = payload.reminder_type;
        rem.remind_at = computeRemindAt(ev.start_datetime, rem.reminder_type, payload.remind_at);
        rem.is_sent = false;
        rem.sent_at = null;
      }
      save();
      return rem;
    },

    deleteReminder(reminderId, actorId = null) {
      const actor = resolveActor(actorId);
      state.reminders = state.reminders.filter(
        (r) => !(r.id === Number(reminderId) && r.organization_membership === actor.id)
      );
      save();
    },

    search({ q = '', organization = null } = {}, actorId = null) {
      const actor = resolveActor(actorId, organization);
      const needle = String(q || '').trim().toLowerCase();
      const results = state.events
        .filter((ev) => canView(ev, actor))
        .filter(
          (ev) =>
            !needle ||
            ev.title.toLowerCase().includes(needle) ||
            ev.description.toLowerCase().includes(needle) ||
            ev.location.toLowerCase().includes(needle)
        )
        .map(enrichEvent);
      return { count: results.length, results };
    },

    getRawEventById(eventId) {
      return state.events.find((e) => e.id === Number(eventId)) || null;
    },

    getRawParticipantsByEvent(eventId) {
      return state.participants
        .filter((p) => p.event === Number(eventId))
        .map(enrichParticipant);
    },

    listRawEvents(orgId = null) {
      return state.events.filter((e) => (orgId == null ? true : e.organization === Number(orgId)));
    },
  };
}
