import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApiError } from './organizationsStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DATA_FILE = path.resolve(__dirname, '..', 'data', 'meetingIntelligence.store.json');

export const MEETING_TYPES = [
  'TEAM_MEETING',
  'PROJECT_MEETING',
  'ONE_TO_ONE',
  'ORGANIZATION_MEETING',
  'SPRINT_PLANNING',
  'DAILY_STANDUP',
  'SPRINT_REVIEW',
  'RETROSPECTIVE',
  'CLIENT_MEETING',
];

export const AGENDA_STATUSES = ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'SKIPPED'];
export const MINUTES_STATUSES = ['DRAFT', 'PUBLISHED'];
export const DECISION_STATUSES = ['PROPOSED', 'APPROVED', 'REJECTED', 'SUPERSEDED'];
export const ACTION_ITEM_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
export const ACTION_ITEM_STATUSES = ['OPEN', 'IN_PROGRESS', 'DONE', 'CANCELLED'];
export const ATTENDANCE_STATUSES = [
  'INVITED',
  'ACCEPTED',
  'DECLINED',
  'TENTATIVE',
  'ATTENDED',
  'ABSENT',
];

const APPROVER_ROLES = new Set(['organization_admin', 'project_manager', 'team_lead']);

export function sanitizeRichText(value, maxLength = 20000) {
  return String(value ?? '')
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim()
    .slice(0, maxLength);
}

export function escapeCsvCell(value) {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function makeSeedState(calendarStore, organizationsStore, projectsStore, teamsStore) {
  const now = new Date().toISOString();
  const events = calendarStore.listRawEvents(1).filter((e) => e.event_type === 'MEETING');
  const firstMeeting = events[0] || null;
  const secondMeeting = events[1] || firstMeeting;
  const proj1 = projectsStore.getRawProjectsByOrganization?.(1)?.[0] || null;
  const team1 = teamsStore.getRawTeamsByOrganization?.(1)?.[0] || null;
  const members = organizationsStore.getRawMembersByOrganization?.(1) || [];
  const alex = members[0]?.id || 1;
  const priya = members[1]?.id || 2;
  const marcus = members[2]?.id || 3;

  const metadata = [];
  const agendaItems = [];
  const minutes = [];
  const decisions = [];
  const actionItems = [];
  const attendance = [];
  const activities = [];

  if (firstMeeting) {
    metadata.push({
      meeting: firstMeeting.id,
      meeting_type: 'DAILY_STANDUP',
      organizer: alex,
      attachment_file_ids: [3],
      updated_at: now,
    });
    agendaItems.push(
      {
        id: 1,
        meeting: firstMeeting.id,
        title: 'Sprint progress & completed stories',
        description: 'Quick round-robin on closed tickets since last sync.',
        presenter: alex,
        duration_minutes: 15,
        position: 0,
        status: 'COMPLETED',
        notes: 'Phase 15 document collaboration delivered on schedule.',
        created_at: now,
        updated_at: now,
      },
      {
        id: 2,
        meeting: firstMeeting.id,
        title: 'Open blockers & review queue',
        description: 'Flag dependencies or deployment risks requiring escalation.',
        presenter: priya,
        duration_minutes: 15,
        position: 1,
        status: 'IN_PROGRESS',
        notes: '',
        created_at: now,
        updated_at: now,
      },
      {
        id: 3,
        meeting: firstMeeting.id,
        title: 'Release readiness confirmation',
        description: 'Confirm QA sign-off and rollback checklist.',
        presenter: marcus,
        duration_minutes: 10,
        position: 2,
        status: 'PENDING',
        notes: '',
        created_at: now,
        updated_at: now,
      }
    );
    minutes.push({
      id: 1,
      meeting: firstMeeting.id,
      summary: 'Aligned engineering and product teams on sprint milestones and release checklist.',
      discussion_points: '- Reviewed Phase 15 private file storage safeguards.\n- Discussed real-time meeting intelligence rollout.',
      decisions_summary: '- Keep Kanban natural page scrolling permanent across all screens.',
      action_items_summary: '- Finalize meeting analytics chart filters before Friday release.',
      risks_and_blockers: '- Need final sign-off on email reminder schedule in staging.',
      next_steps: '- Publish meeting notes and track action items directly inside linked tasks.',
      status: 'PUBLISHED',
      attachment_file_ids: [3],
      created_by: alex,
      published_at: now,
      created_at: now,
      updated_at: now,
    });
    decisions.push({
      id: 1,
      organization: 1,
      meeting: firstMeeting.id,
      project: proj1?.id || null,
      team: team1?.id || null,
      title: 'Keep meeting minutes sanitized as structured plain text',
      description: 'Store meeting minutes without arbitrary HTML or inline scripts to eliminate injection risks.',
      owner: alex,
      reasoning: 'Protects workspace members while keeping structured reading and export reliable.',
      status: 'APPROVED',
      decision_date: now.slice(0, 10),
      decided_at: now,
      linked_task_ids: [],
      attachment_file_ids: [],
      history: [
        { action: 'created', actor: 'Alex Rivera', status: 'PROPOSED', at: now },
        { action: 'approved', actor: 'Alex Rivera', status: 'APPROVED', at: now },
      ],
      created_by: alex,
      created_at: now,
      updated_at: now,
    });
    if (secondMeeting && secondMeeting.id !== firstMeeting.id) {
      metadata.push({
        meeting: secondMeeting.id,
        meeting_type: 'SPRINT_PLANNING',
        organizer: priya,
        attachment_file_ids: [2],
        updated_at: now,
      });
      decisions.push({
        id: 2,
        organization: 1,
        meeting: secondMeeting.id,
        project: proj1?.id || null,
        team: team1?.id || null,
        title: 'Consolidate action item tracking into existing Tasks module',
        description: 'Avoid creating a duplicate task database; always link action items one-to-one with real Tasks.',
        owner: priya,
        reasoning: 'Single source of truth for priorities, assignees, Kanban status, and SLA alerts.',
        status: 'PROPOSED',
        decision_date: now.slice(0, 10),
        decided_at: null,
        linked_task_ids: [],
        attachment_file_ids: [],
        history: [{ action: 'created', actor: 'Priya Nair', status: 'PROPOSED', at: now }],
        created_by: priya,
        created_at: now,
        updated_at: now,
      });
    }
    actionItems.push({
      id: 1,
      meeting: firstMeeting.id,
      title: 'Verify staging reminder deduplication keys',
      description: 'Confirm Celery reminders never send duplicate alerts on task retries.',
      assigned_to: marcus,
      project: proj1?.id || null,
      team: team1?.id || null,
      linked_task: null,
      due_date: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
      priority: 'HIGH',
      status: 'OPEN',
      created_by: alex,
      created_at: now,
      updated_at: now,
    });
    activities.push({
      id: 1,
      meeting: firstMeeting.id,
      actor: alex,
      action: 'minutes_published',
      metadata: { minutes_id: 1 },
      created_at: now,
    });
  }

  return {
    nextAgendaId: agendaItems.length + 1,
    nextMinutesId: minutes.length + 1,
    nextDecisionId: decisions.length + 1,
    nextActionItemId: actionItems.length + 1,
    nextActivityId: activities.length + 1,
    metadata,
    agendaItems,
    minutes,
    decisions,
    actionItems,
    attendance,
    activities,
  };
}

export function createMeetingIntelligenceStore(
  organizationsStore,
  teamsStore,
  projectsStore,
  tasksStore,
  calendarStore,
  notificationsStore = null,
  filesStore = null,
  { filePath = DEFAULT_DATA_FILE, persist = true } = {}
) {
  let wsHub = null;

  function load() {
    if (persist && fs.existsSync(filePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (parsed && Array.isArray(parsed.agendaItems) && Array.isArray(parsed.decisions)) {
          return parsed;
        }
      } catch {
        // Fallback to seed state
      }
    }
    const seeded = makeSeedState(calendarStore, organizationsStore, projectsStore, teamsStore);
    if (persist) {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, JSON.stringify(seeded, null, 2), 'utf8');
    }
    return seeded;
  }

  const state = load();

  function save() {
    if (!persist) return;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf8');
  }

  function resolveActor(actorId, expectedOrgId = null) {
    const actor = organizationsStore.getRawMembershipById(Number(actorId) || 1);
    if (!actor) throw new ApiError(404, 'Active employee identity not found.');
    if (expectedOrgId != null && actor.organization !== Number(expectedOrgId)) {
      throw new ApiError(403, 'Cross-organization access denied.');
    }
    return actor;
  }

  function getMeetingOrThrow(meetingId, actorId) {
    const event = calendarStore.getRawEventById(meetingId);
    if (!event) throw new ApiError(404, 'Meeting not found.');
    const actor = resolveActor(actorId, event.organization);
    return { event, actor };
  }

  function recordActivity(meetingId, actor, action, metadata = {}) {
    const entry = {
      id: state.nextActivityId++,
      meeting: Number(meetingId),
      actor: actor?.id || null,
      actor_name: actor?.full_name || 'System',
      action,
      metadata,
      created_at: new Date().toISOString(),
    };
    state.activities.unshift(entry);
    wsHub?.broadcastToMeeting?.(meetingId, 'meeting.activity_created', entry);
    return entry;
  }

  function notifyUser({ orgId, recipientId, senderId, type, category, title, message, meetingId, actionUrl, dedupKey }) {
    if (!notificationsStore || !recipientId || typeof notificationsStore.createNotification !== 'function') return;
    try {
      notificationsStore.createNotification({
        organization: orgId,
        recipient: recipientId,
        sender: senderId || null,
        notification_type: type,
        category,
        title,
        message,
        related_object_type: 'meeting',
        related_object_id: String(meetingId || ''),
        action_url: actionUrl,
        priority: 'NORMAL',
        dedup_key: dedupKey,
        allow_self: false,
      });
    } catch {
      // Non-blocking notification failure
    }
  }

  function memberName(id) {
    if (!id) return null;
    return organizationsStore.getRawMembershipById(id)?.full_name || null;
  }

  function enrichAgenda(item) {
    return {
      ...item,
      presenter_name: memberName(item.presenter),
    };
  }

  function enrichMinutes(row) {
    return {
      ...row,
      created_by_name: memberName(row.created_by),
      meeting_title: calendarStore.getRawEventById(row.meeting)?.title || 'Meeting',
    };
  }

  function enrichDecision(d) {
    const meeting = d.meeting ? calendarStore.getRawEventById(d.meeting) : null;
    const project = d.project ? projectsStore.getRawProjectById(d.project) : null;
    const team = d.team ? teamsStore.getRawTeamById?.(d.team) : null;
    return {
      ...d,
      owner_name: memberName(d.owner),
      created_by_name: memberName(d.created_by),
      meeting_title: meeting?.title || null,
      project_name: project?.name || null,
      team_name: team?.name || null,
    };
  }

  function enrichActionItem(item) {
    const linkedTask = item.linked_task ? tasksStore.getRawTaskById?.(item.linked_task) : null;
    const project = item.project ? projectsStore.getRawProjectById(item.project) : null;
    const team = item.team ? teamsStore.getRawTeamById?.(item.team) : null;
    return {
      ...item,
      assigned_to_name: memberName(item.assigned_to),
      project_name: project?.name || null,
      team_name: team?.name || null,
      linked_task_key: linkedTask?.task_key || null,
      linked_task_status: linkedTask?.status || null,
      effective_status:
        linkedTask?.status === 'done'
          ? 'DONE'
          : linkedTask?.status === 'in_progress'
          ? 'IN_PROGRESS'
          : linkedTask?.status === 'cancelled'
          ? 'CANCELLED'
          : item.status,
    };
  }

  function getOrInitMetadata(event) {
    let meta = state.metadata.find((m) => m.meeting === event.id);
    if (!meta) {
      meta = {
        meeting: event.id,
        meeting_type: 'TEAM_MEETING',
        organizer: event.created_by || null,
        attachment_file_ids: [],
        updated_at: new Date().toISOString(),
      };
      state.metadata.push(meta);
    }
    return meta;
  }

  return {
    setWsHub(hub) {
      wsHub = hub;
    },

    // -------- Metadata --------
    getMetadata(meetingId, actorId = null) {
      const { event } = getMeetingOrThrow(meetingId, actorId);
      const meta = getOrInitMetadata(event);
      const attachedFiles = (meta.attachment_file_ids || [])
        .map((fid) => {
          try {
            return filesStore?.getFile?.(fid, actorId) || null;
          } catch {
            return null;
          }
        })
        .filter(Boolean);
      return {
        ...meta,
        organizer_name: memberName(meta.organizer),
        attachments: attachedFiles,
      };
    },

    updateMetadata(meetingId, payload = {}, actorId = null) {
      const { event, actor } = getMeetingOrThrow(meetingId, actorId);
      const meta = getOrInitMetadata(event);
      if (payload.meeting_type !== undefined) {
        const mt = String(payload.meeting_type).toUpperCase();
        if (!MEETING_TYPES.includes(mt)) {
          throw new ApiError(400, 'Unsupported meeting type.');
        }
        meta.meeting_type = mt;
      }
      if (payload.organizer !== undefined) {
        meta.organizer = payload.organizer ? Number(payload.organizer) : null;
      }
      if (Array.isArray(payload.attachment_file_ids)) {
        meta.attachment_file_ids = Array.from(
          new Set(payload.attachment_file_ids.map(Number).filter((n) => Number.isInteger(n) && n > 0))
        );
      }
      meta.updated_at = new Date().toISOString();
      recordActivity(event.id, actor, 'metadata_updated', { meeting_type: meta.meeting_type });
      wsHub?.broadcastToMeeting?.(event.id, 'meeting.status_updated', {
        meeting_id: event.id,
        meeting_type: meta.meeting_type,
      });
      save();
      return this.getMetadata(event.id, actorId);
    },

    // -------- Agenda --------
    listAgenda(meetingId, actorId = null) {
      const { event } = getMeetingOrThrow(meetingId, actorId);
      const items = state.agendaItems
        .filter((i) => i.meeting === event.id)
        .sort((a, b) => a.position - b.position || a.id - b.id)
        .map(enrichAgenda);
      const totalMinutes = items.reduce((sum, i) => sum + Number(i.duration_minutes || 0), 0);
      const meetingMinutes = Math.max(
        0,
        Math.round((new Date(event.end_datetime) - new Date(event.start_datetime)) / 60000)
      );
      return {
        results: items,
        total_duration_minutes: totalMinutes,
        meeting_duration_minutes: meetingMinutes,
        exceeds_meeting_duration: meetingMinutes > 0 && totalMinutes > meetingMinutes,
      };
    },

    addAgendaItem(meetingId, payload = {}, actorId = null) {
      const { event, actor } = getMeetingOrThrow(meetingId, actorId);
      const title = sanitizeRichText(payload.title, 200);
      if (!title) throw new ApiError(400, 'Agenda item title is required.');
      const duration = Number(payload.duration_minutes ?? 10);
      if (!Number.isFinite(duration) || duration < 1 || duration > 480) {
        throw new ApiError(400, 'Agenda duration must be between 1 and 480 minutes.');
      }
      const existing = state.agendaItems.filter((i) => i.meeting === event.id);
      const now = new Date().toISOString();
      const item = {
        id: state.nextAgendaId++,
        meeting: event.id,
        title,
        description: sanitizeRichText(payload.description, 4000),
        presenter: payload.presenter ? Number(payload.presenter) : null,
        duration_minutes: Math.round(duration),
        position: payload.position !== undefined ? Number(payload.position) : existing.length,
        status: AGENDA_STATUSES.includes(String(payload.status || '').toUpperCase())
          ? String(payload.status).toUpperCase()
          : 'PENDING',
        notes: sanitizeRichText(payload.notes, 4000),
        created_at: now,
        updated_at: now,
      };
      state.agendaItems.push(item);
      recordActivity(event.id, actor, 'agenda_added', { title });
      save();
      return enrichAgenda(item);
    },

    updateAgendaItem(itemId, payload = {}, actorId = null) {
      const item = state.agendaItems.find((i) => i.id === Number(itemId));
      if (!item) throw new ApiError(404, 'Agenda item not found.');
      const { event, actor } = getMeetingOrThrow(item.meeting, actorId);
      if (payload.title !== undefined) {
        const title = sanitizeRichText(payload.title, 200);
        if (!title) throw new ApiError(400, 'Agenda item title cannot be empty.');
        item.title = title;
      }
      if (payload.description !== undefined) item.description = sanitizeRichText(payload.description, 4000);
      if (payload.notes !== undefined) item.notes = sanitizeRichText(payload.notes, 4000);
      if (payload.presenter !== undefined) item.presenter = payload.presenter ? Number(payload.presenter) : null;
      if (payload.duration_minutes !== undefined) {
        const d = Number(payload.duration_minutes);
        if (!Number.isFinite(d) || d < 1 || d > 480) {
          throw new ApiError(400, 'Agenda duration must be between 1 and 480 minutes.');
        }
        item.duration_minutes = Math.round(d);
      }
      if (payload.position !== undefined) item.position = Math.max(0, Number(payload.position) || 0);
      if (payload.status !== undefined) {
        const st = String(payload.status).toUpperCase();
        if (!AGENDA_STATUSES.includes(st)) throw new ApiError(400, 'Invalid agenda status.');
        item.status = st;
      }
      item.updated_at = new Date().toISOString();
      recordActivity(event.id, actor, 'agenda_updated', { item_id: item.id, title: item.title });
      save();
      return enrichAgenda(item);
    },

    deleteAgendaItem(itemId, actorId = null) {
      const item = state.agendaItems.find((i) => i.id === Number(itemId));
      if (!item) throw new ApiError(404, 'Agenda item not found.');
      const { event, actor } = getMeetingOrThrow(item.meeting, actorId);
      state.agendaItems = state.agendaItems.filter((i) => i.id !== item.id);
      recordActivity(event.id, actor, 'agenda_deleted', { title: item.title });
      save();
    },

    // -------- Minutes --------
    listAllMinutes({ organization = null, status = '' } = {}, actorId = null) {
      const actor = resolveActor(actorId, organization);
      const allowedEventIds = new Set(
        calendarStore.listRawEvents(actor.organization).map((e) => e.id)
      );
      let rows = state.minutes.filter((m) => allowedEventIds.has(m.meeting));
      if (status) rows = rows.filter((m) => m.status === String(status).toUpperCase());
      rows.sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
      return { count: rows.length, results: rows.map(enrichMinutes) };
    },

    listMinutes(meetingId, actorId = null) {
      const { event } = getMeetingOrThrow(meetingId, actorId);
      const rows = state.minutes
        .filter((m) => m.meeting === event.id)
        .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));
      return { results: rows.map(enrichMinutes) };
    },

    createMinutes(meetingId, payload = {}, actorId = null) {
      const { event, actor } = getMeetingOrThrow(meetingId, actorId);
      const now = new Date().toISOString();
      const row = {
        id: state.nextMinutesId++,
        meeting: event.id,
        summary: sanitizeRichText(payload.summary),
        discussion_points: sanitizeRichText(payload.discussion_points),
        decisions_summary: sanitizeRichText(payload.decisions_summary),
        action_items_summary: sanitizeRichText(payload.action_items_summary),
        risks_and_blockers: sanitizeRichText(payload.risks_and_blockers),
        next_steps: sanitizeRichText(payload.next_steps),
        status: 'DRAFT',
        attachment_file_ids: Array.isArray(payload.attachment_file_ids)
          ? payload.attachment_file_ids.map(Number).filter(Boolean)
          : [],
        created_by: actor.id,
        published_at: null,
        created_at: now,
        updated_at: now,
      };
      state.minutes.unshift(row);
      recordActivity(event.id, actor, 'minutes_created', { minutes_id: row.id });
      save();
      return enrichMinutes(row);
    },

    updateMinutes(minutesId, payload = {}, actorId = null) {
      const row = state.minutes.find((m) => m.id === Number(minutesId));
      if (!row) throw new ApiError(404, 'Meeting minutes not found.');
      const { event, actor } = getMeetingOrThrow(row.meeting, actorId);
      const textFields = [
        'summary',
        'discussion_points',
        'decisions_summary',
        'action_items_summary',
        'risks_and_blockers',
        'next_steps',
      ];
      for (const field of textFields) {
        if (payload[field] !== undefined) row[field] = sanitizeRichText(payload[field]);
      }
      if (Array.isArray(payload.attachment_file_ids)) {
        row.attachment_file_ids = payload.attachment_file_ids.map(Number).filter(Boolean);
      }
      row.updated_at = new Date().toISOString();
      recordActivity(event.id, actor, 'minutes_updated', { minutes_id: row.id });
      save();
      return enrichMinutes(row);
    },

    publishMinutes(minutesId, actorId = null) {
      const row = state.minutes.find((m) => m.id === Number(minutesId));
      if (!row) throw new ApiError(404, 'Meeting minutes not found.');
      const { event, actor } = getMeetingOrThrow(row.meeting, actorId);
      const now = new Date().toISOString();
      row.status = 'PUBLISHED';
      row.published_at = now;
      row.updated_at = now;
      recordActivity(event.id, actor, 'minutes_published', { minutes_id: row.id });

      const parts = calendarStore.getRawParticipantsByEvent(event.id);
      for (const p of parts) {
        const uid = p.organization_membership;
        if (uid && uid !== actor.id) {
          notifyUser({
            orgId: event.organization,
            recipientId: uid,
            senderId: actor.id,
            type: 'MINUTES_PUBLISHED',
            category: 'CALENDAR',
            title: `Minutes published: ${event.title}`,
            message: `${actor.full_name} published minutes for "${event.title}".`,
            meetingId: event.id,
            actionUrl: `/meetings/${event.id}/minutes`,
            dedupKey: `minutes:${row.id}:published:user:${uid}`,
          });
        }
      }
      save();
      return enrichMinutes(row);
    },

    // -------- Decisions --------
    listDecisions(query = {}, actorId = null) {
      const actor = resolveActor(actorId, query.organization || null);
      let rows = state.decisions.filter((d) => d.organization === actor.organization);
      if (query.status && query.status !== 'ALL') {
        rows = rows.filter((d) => d.status === String(query.status).toUpperCase());
      }
      if (query.project && query.project !== 'all') {
        rows = rows.filter((d) => d.project === Number(query.project));
      }
      if (query.team && query.team !== 'all') {
        rows = rows.filter((d) => d.team === Number(query.team));
      }
      if (query.meeting) {
        rows = rows.filter((d) => d.meeting === Number(query.meeting));
      }
      if (query.search) {
        const q = String(query.search).trim().toLowerCase();
        rows = rows.filter(
          (d) =>
            d.title.toLowerCase().includes(q) ||
            String(d.description || '').toLowerCase().includes(q) ||
            String(d.reasoning || '').toLowerCase().includes(q)
        );
      }
      if (query.date_from) {
        rows = rows.filter((d) => (d.decision_date || d.created_at.slice(0, 10)) >= query.date_from);
      }
      if (query.date_to) {
        rows = rows.filter((d) => (d.decision_date || d.created_at.slice(0, 10)) <= query.date_to);
      }
      rows.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      return { count: rows.length, results: rows.map(enrichDecision) };
    },

    createDecision(payload = {}, actorId = null) {
      const orgId = Number(payload.organization) || 1;
      const actor = resolveActor(actorId, orgId);
      const title = sanitizeRichText(payload.title, 220);
      if (!title) throw new ApiError(400, 'Decision title is required.');
      const now = new Date().toISOString();
      const d = {
        id: state.nextDecisionId++,
        organization: actor.organization,
        meeting: payload.meeting ? Number(payload.meeting) : null,
        project: payload.project ? Number(payload.project) : null,
        team: payload.team ? Number(payload.team) : null,
        title,
        description: sanitizeRichText(payload.description, 4000),
        owner: payload.owner ? Number(payload.owner) : actor.id,
        reasoning: sanitizeRichText(payload.reasoning, 4000),
        status: 'PROPOSED',
        decision_date: payload.decision_date || now.slice(0, 10),
        decided_at: null,
        linked_task_ids: Array.isArray(payload.linked_task_ids)
          ? payload.linked_task_ids.map(Number).filter(Boolean)
          : [],
        attachment_file_ids: Array.isArray(payload.attachment_file_ids)
          ? payload.attachment_file_ids.map(Number).filter(Boolean)
          : [],
        history: [{ action: 'created', actor: actor.full_name, status: 'PROPOSED', at: now }],
        created_by: actor.id,
        created_at: now,
        updated_at: now,
      };
      state.decisions.unshift(d);
      if (d.meeting) {
        recordActivity(d.meeting, actor, 'decision_created', { decision_id: d.id, title });
      }
      save();
      return enrichDecision(d);
    },

    updateDecision(decisionId, payload = {}, actorId = null) {
      const d = state.decisions.find((row) => row.id === Number(decisionId));
      if (!d) throw new ApiError(404, 'Decision not found.');
      const actor = resolveActor(actorId, d.organization);
      if (!APPROVER_ROLES.has(actor.role) && d.created_by !== actor.id && d.owner !== actor.id) {
        throw new ApiError(403, 'Not authorized to modify this decision.');
      }
      if (payload.title !== undefined) {
        const title = sanitizeRichText(payload.title, 220);
        if (!title) throw new ApiError(400, 'Decision title cannot be empty.');
        d.title = title;
      }
      if (payload.description !== undefined) d.description = sanitizeRichText(payload.description, 4000);
      if (payload.reasoning !== undefined) d.reasoning = sanitizeRichText(payload.reasoning, 4000);
      if (payload.owner !== undefined) d.owner = payload.owner ? Number(payload.owner) : null;
      if (payload.project !== undefined) d.project = payload.project ? Number(payload.project) : null;
      if (payload.team !== undefined) d.team = payload.team ? Number(payload.team) : null;
      if (payload.decision_date !== undefined) d.decision_date = payload.decision_date || null;
      if (Array.isArray(payload.linked_task_ids)) {
        d.linked_task_ids = payload.linked_task_ids.map(Number).filter(Boolean);
      }
      if (payload.status !== undefined) {
        const st = String(payload.status).toUpperCase();
        if (!DECISION_STATUSES.includes(st)) throw new ApiError(400, 'Invalid decision status.');
        if (st !== d.status && !APPROVER_ROLES.has(actor.role)) {
          throw new ApiError(403, 'Only admins, project managers, or team leads can change decision status.');
        }
        d.status = st;
      }
      const now = new Date().toISOString();
      d.history = [...(d.history || []), { action: 'updated', actor: actor.full_name, status: d.status, at: now }];
      d.updated_at = now;
      save();
      return enrichDecision(d);
    },

    transitionDecision(decisionId, nextStatus, actorId = null) {
      const d = state.decisions.find((row) => row.id === Number(decisionId));
      if (!d) throw new ApiError(404, 'Decision not found.');
      const actor = resolveActor(actorId, d.organization);
      if (!APPROVER_ROLES.has(actor.role)) {
        throw new ApiError(
          403,
          'Only admins, project managers, or team leads can approve or reject decisions.'
        );
      }
      const target = String(nextStatus).toUpperCase();
      if (!['APPROVED', 'REJECTED', 'SUPERSEDED'].includes(target)) {
        throw new ApiError(400, 'Unsupported decision transition.');
      }
      const now = new Date().toISOString();
      d.status = target;
      d.decided_at = now;
      d.updated_at = now;
      d.history = [...(d.history || []), { action: target.toLowerCase(), actor: actor.full_name, status: target, at: now }];
      if (d.meeting) {
        recordActivity(d.meeting, actor, `decision_${target.toLowerCase()}`, { decision_id: d.id, title: d.title });
      }
      if (target === 'APPROVED' && d.owner && d.owner !== actor.id) {
        notifyUser({
          orgId: d.organization,
          recipientId: d.owner,
          senderId: actor.id,
          type: 'DECISION_APPROVED',
          category: 'SYSTEM',
          title: `Decision approved: ${d.title}`,
          message: `${actor.full_name} approved decision "${d.title}".`,
          meetingId: d.meeting,
          actionUrl: '/decisions',
          dedupKey: `decision:${d.id}:approved:user:${d.owner}`,
        });
      }
      save();
      return enrichDecision(d);
    },

    // -------- Action Items (linked 1:1 to real Tasks) --------
    listActionItems(meetingId, actorId = null) {
      const { event } = getMeetingOrThrow(meetingId, actorId);
      const rows = state.actionItems
        .filter((a) => a.meeting === event.id)
        .sort((a, b) => b.id - a.id)
        .map(enrichActionItem);
      const done = rows.filter((r) => r.effective_status === 'DONE').length;
      return {
        results: rows,
        total: rows.length,
        completed: done,
        completion_rate: rows.length ? Math.round((done / rows.length) * 100) : 0,
      };
    },

    createActionItem(meetingId, payload = {}, actorId = null) {
      const { event, actor } = getMeetingOrThrow(meetingId, actorId);
      const title = sanitizeRichText(payload.title, 220);
      if (!title) throw new ApiError(400, 'Action item title is required.');
      const priority = String(payload.priority || 'MEDIUM').toUpperCase();
      if (!ACTION_ITEM_PRIORITIES.includes(priority)) {
        throw new ApiError(400, 'Invalid action item priority.');
      }
      const now = new Date().toISOString();
      const item = {
        id: state.nextActionItemId++,
        meeting: event.id,
        title,
        description: sanitizeRichText(payload.description, 4000),
        assigned_to: payload.assigned_to ? Number(payload.assigned_to) : null,
        project: payload.project ? Number(payload.project) : event.related_project || null,
        team: payload.team ? Number(payload.team) : event.related_team || null,
        linked_task: null,
        due_date: payload.due_date || null,
        priority,
        status: 'OPEN',
        created_by: actor.id,
        created_at: now,
        updated_at: now,
      };
      state.actionItems.unshift(item);
      recordActivity(event.id, actor, 'action_item_created', { title });
      if (item.assigned_to && item.assigned_to !== actor.id) {
        notifyUser({
          orgId: event.organization,
          recipientId: item.assigned_to,
          senderId: actor.id,
          type: 'ACTION_ITEM_ASSIGNED',
          category: 'TASK',
          title: `Action item assigned: ${item.title}`,
          message: `${actor.full_name} assigned you an action item from "${event.title}".`,
          meetingId: event.id,
          actionUrl: `/meetings/${event.id}/action-items`,
          dedupKey: `action_item:${item.id}:assigned:user:${item.assigned_to}`,
        });
      }
      save();
      return enrichActionItem(item);
    },

    updateActionItem(itemId, payload = {}, actorId = null) {
      const item = state.actionItems.find((a) => a.id === Number(itemId));
      if (!item) throw new ApiError(404, 'Action item not found.');
      getMeetingOrThrow(item.meeting, actorId);
      if (payload.status !== undefined) {
        const st = String(payload.status).toUpperCase();
        if (!ACTION_ITEM_STATUSES.includes(st)) throw new ApiError(400, 'Invalid action item status.');
        item.status = st;
      }
      if (payload.title !== undefined) item.title = sanitizeRichText(payload.title, 220) || item.title;
      if (payload.assigned_to !== undefined) item.assigned_to = payload.assigned_to ? Number(payload.assigned_to) : null;
      if (payload.due_date !== undefined) item.due_date = payload.due_date || null;
      if (payload.priority !== undefined && ACTION_ITEM_PRIORITIES.includes(String(payload.priority).toUpperCase())) {
        item.priority = String(payload.priority).toUpperCase();
      }
      item.updated_at = new Date().toISOString();
      save();
      return enrichActionItem(item);
    },

    createTaskFromActionItem(itemId, actorId = null) {
      const item = state.actionItems.find((a) => a.id === Number(itemId));
      if (!item) throw new ApiError(404, 'Action item not found.');
      const { event, actor } = getMeetingOrThrow(item.meeting, actorId);

      // Idempotency guard: prevent duplicate task creation
      if (item.linked_task) {
        return {
          action_item: enrichActionItem(item),
          created: false,
          message: 'A task is already linked to this action item.',
        };
      }

      const fallbackProject = projectsStore.getRawProjectsByOrganization?.(event.organization)?.[0]?.id || null;
      const projectId = item.project || event.related_project || fallbackProject;
      if (!projectId) {
        throw new ApiError(400, 'Please link a project before converting this action item to a task.');
      }

      const createdTask = tasksStore.createTask(
        {
          organization: event.organization,
          project: projectId,
          team: item.team || event.related_team || null,
          title: item.title,
          description: item.description || `Action item from meeting: ${event.title}`,
          assignee: item.assigned_to || null,
          priority: item.priority.toLowerCase(),
          status: 'todo',
          due_date: item.due_date || null,
        },
        actor.id
      );

      item.linked_task = createdTask.id;
      item.project = projectId;
      item.updated_at = new Date().toISOString();
      recordActivity(event.id, actor, 'action_item_task_created', {
        action_item_id: item.id,
        task_id: createdTask.id,
        task_key: createdTask.task_key,
      });
      save();
      return {
        action_item: enrichActionItem(item),
        task: createdTask,
        created: true,
      };
    },

    // -------- Attendance --------
    getAttendance(meetingId, actorId = null) {
      const { event } = getMeetingOrThrow(meetingId, actorId);
      const participants = calendarStore.getRawParticipantsByEvent(event.id);
      const rows = participants.map((p) => {
        const rec = state.attendance.find((a) => a.participant_id === p.id);
        const derivedStatus =
          rec?.attendance_status ||
          (p.invitation_status && p.invitation_status !== 'PENDING'
            ? p.invitation_status
            : 'INVITED');
        return {
          participant_id: p.id,
          member_id: p.organization_membership,
          full_name: p.member?.full_name || memberName(p.organization_membership) || 'Member',
          email: p.member?.email || '',
          invitation_status: p.invitation_status,
          attendance_status: derivedStatus,
          notes: rec?.notes || '',
          recorded_at: rec?.recorded_at || p.response_at || null,
        };
      });
      const total = rows.length;
      const attended = rows.filter((r) => r.attendance_status === 'ATTENDED').length;
      return {
        meeting_id: event.id,
        results: rows,
        total_participants: total,
        attended_count: attended,
        attendance_percentage: total ? Math.round((attended / total) * 1000) / 10 : 0,
      };
    },

    updateAttendance(meetingId, payload = {}, actorId = null) {
      const { event, actor } = getMeetingOrThrow(meetingId, actorId);
      const participantId = Number(payload.participant_id);
      const nextStatus = String(payload.attendance_status || '').toUpperCase();
      if (!ATTENDANCE_STATUSES.includes(nextStatus)) {
        throw new ApiError(400, 'Invalid attendance status.');
      }
      const participants = calendarStore.getRawParticipantsByEvent(event.id);
      const target = participants.find((p) => p.id === participantId);
      if (!target) {
        throw new ApiError(404, 'Participant not found on this meeting.');
      }
      let rec = state.attendance.find((a) => a.participant_id === participantId);
      const now = new Date().toISOString();
      if (!rec) {
        rec = {
          meeting: event.id,
          participant_id: participantId,
          attendance_status: nextStatus,
          notes: sanitizeRichText(payload.notes || '', 255),
          recorded_by: actor.id,
          recorded_at: now,
        };
        state.attendance.push(rec);
      } else {
        rec.attendance_status = nextStatus;
        if (payload.notes !== undefined) rec.notes = sanitizeRichText(payload.notes, 255);
        rec.recorded_by = actor.id;
        rec.recorded_at = now;
      }
      recordActivity(event.id, actor, 'attendance_updated', {
        participant_id: participantId,
        attendance_status: nextStatus,
      });
      wsHub?.broadcastToMeeting?.(event.id, 'meeting.attendance_updated', {
        meeting_id: event.id,
        participant_id: participantId,
        attendance_status: nextStatus,
      });
      save();
      return this.getAttendance(event.id, actorId);
    },

    exportAttendanceCsv(meetingId, actorId = null) {
      const data = this.getAttendance(meetingId, actorId);
      const header = ['Participant', 'Email', 'RSVP Status', 'Attendance Status', 'Notes', 'Recorded At'];
      const lines = [
        header.map(escapeCsvCell).join(','),
        ...data.results.map((r) =>
          [r.full_name, r.email, r.invitation_status, r.attendance_status, r.notes, r.recorded_at || '']
            .map(escapeCsvCell)
            .join(',')
        ),
      ];
      return lines.join('\n');
    },

    // -------- Activity --------
    listActivity(meetingId, actorId = null) {
      const { event } = getMeetingOrThrow(meetingId, actorId);
      const rows = state.activities
        .filter((a) => a.meeting === event.id)
        .slice(0, 100)
        .map((a) => ({
          ...a,
          actor_name: a.actor_name || memberName(a.actor) || 'System',
        }));
      return { results: rows };
    },

    // -------- Real Analytics --------
    getAnalytics(query = {}, actorId = null) {
      const actor = resolveActor(actorId, query.organization || null);
      let events = calendarStore
        .listRawEvents(actor.organization)
        .filter((e) => e.event_type === 'MEETING');

      if (query.team && query.team !== 'all') {
        events = events.filter((e) => e.related_team === Number(query.team));
      }
      if (query.project && query.project !== 'all') {
        events = events.filter((e) => e.related_project === Number(query.project));
      }
      if (query.date_from) {
        events = events.filter((e) => e.start_datetime.slice(0, 10) >= query.date_from);
      }
      if (query.date_to) {
        events = events.filter((e) => e.start_datetime.slice(0, 10) <= query.date_to);
      }

      const eventIds = new Set(events.map((e) => e.id));
      const totalMeetings = events.length;
      const cancelledMeetings = events.filter((e) => e.status === 'CANCELLED').length;
      const durations = events.map((e) =>
        Math.max(0, (new Date(e.end_datetime) - new Date(e.start_datetime)) / 60000)
      );
      const avgDuration = durations.length
        ? Math.round((durations.reduce((a, b) => a + b, 0) / durations.length) * 10) / 10
        : 0;

      const byTypeMap = new Map();
      const byTeamMap = new Map();
      const byProjectMap = new Map();
      for (const e of events) {
        const meta = state.metadata.find((m) => m.meeting === e.id);
        const typeKey = meta?.meeting_type || 'TEAM_MEETING';
        byTypeMap.set(typeKey, (byTypeMap.get(typeKey) || 0) + 1);

        const teamName = e.related_team
          ? teamsStore.getRawTeamById?.(e.related_team)?.name || `Team #${e.related_team}`
          : 'Unassigned';
        byTeamMap.set(teamName, (byTeamMap.get(teamName) || 0) + 1);

        const projName = e.related_project
          ? projectsStore.getRawProjectById(e.related_project)?.name || `Project #${e.related_project}`
          : 'General';
        byProjectMap.set(projName, (byProjectMap.get(projName) || 0) + 1);
      }

      const scopedActions = state.actionItems
        .filter((a) => eventIds.has(a.meeting))
        .map(enrichActionItem);
      const today = new Date().toISOString().slice(0, 10);
      const actionItemsCreated = scopedActions.length;
      const actionItemsCompleted = scopedActions.filter((a) => a.effective_status === 'DONE').length;
      const overdueActionItems = scopedActions.filter(
        (a) =>
          a.due_date &&
          a.due_date < today &&
          a.effective_status !== 'DONE' &&
          a.effective_status !== 'CANCELLED'
      ).length;

      const scopedDecisions = state.decisions.filter(
        (d) =>
          d.organization === actor.organization &&
          (!query.project || query.project === 'all' || d.project === Number(query.project)) &&
          (!query.team || query.team === 'all' || d.team === Number(query.team))
      );

      let attTotal = 0;
      let attAttended = 0;
      for (const e of events) {
        const parts = calendarStore.getRawParticipantsByEvent(e.id);
        for (const p of parts) {
          attTotal += 1;
          const rec = state.attendance.find((a) => a.participant_id === p.id);
          if (rec?.attendance_status === 'ATTENDED') attAttended += 1;
        }
      }

      return {
        total_meetings: totalMeetings,
        cancelled_meetings: cancelledMeetings,
        average_duration_minutes: avgDuration,
        attendance_rate: attTotal ? Math.round((attAttended / attTotal) * 1000) / 10 : 0,
        decisions_made: scopedDecisions.length,
        decisions_approved: scopedDecisions.filter((d) => d.status === 'APPROVED').length,
        action_items_created: actionItemsCreated,
        action_items_completed: actionItemsCompleted,
        overdue_action_items: overdueActionItems,
        meetings_by_type: Array.from(byTypeMap.entries()).map(([name, value]) => ({ name, value })),
        meetings_by_team: Array.from(byTeamMap.entries()).map(([name, value]) => ({ name, value })),
        meetings_by_project: Array.from(byProjectMap.entries()).map(([name, value]) => ({ name, value })),
      };
    },
  };
}
