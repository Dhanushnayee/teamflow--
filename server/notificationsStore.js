import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ApiError } from './organizationsStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_NOTIFICATIONS_FILE = path.resolve(
  __dirname,
  '..',
  'data',
  'notifications.store.json'
);

export const NOTIFICATION_CATEGORIES = [
  'TASK',
  'PROJECT',
  'TEAM',
  'CHAT',
  'CALENDAR',
  'MEETING',
  'ORGANIZATION',
  'SYSTEM',
];

export const NOTIFICATION_PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];

const DEFAULT_EMAIL_CATEGORIES = new Set([
  'TASK',
  'PROJECT',
  'CALENDAR',
  'MEETING',
  'ORGANIZATION',
]);

export function validateSafeActionUrl(value) {
  const cleaned = String(value || '').trim();
  if (!cleaned) return '';
  if (cleaned.startsWith('/') && !cleaned.startsWith('//')) {
    return cleaned;
  }
  try {
    const parsed = new URL(cleaned);
    if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && parsed.host) {
      return cleaned;
    }
  } catch {
    // Fall through
  }
  throw new ApiError(400, 'Action URL must be a relative path or an http(s) URL.');
}

function buildSeedState(organizationsStore, projectsStore, tasksStore, calendarStore) {
  const orgs = organizationsStore.listOrganizations().results || [];
  const primaryOrg = orgs.find((o) => o.id === 1) || orgs[0];
  if (!primaryOrg) {
    return {
      nextNotificationId: 1,
      nextPreferenceId: 1,
      nextDeliveryId: 1,
      notifications: [],
      preferences: [],
      deliveries: [],
    };
  }

  const members = organizationsStore.getRawMembersByOrganization(primaryOrg.id);
  const alex = members[0];
  const priya = members[1] || alex;
  const marcus = members[2] || alex;

  const projects = projectsStore.getRawProjectsByOrganization(primaryOrg.id);
  const firstProj = projects[0] || null;
  let firstTask = null;
  try {
    firstTask = (tasksStore.listTasks({ organization: primaryOrg.id, pageSize: 5 }).results || [])[0] || null;
  } catch {
    firstTask = null;
  }
  let firstMeeting = null;
  try {
    firstMeeting = (calendarStore.listEvents({ organization: primaryOrg.id }, alex.id, { onlyMeetings: true }).results || [])[0] || null;
  } catch {
    firstMeeting = null;
  }

  const now = Date.now();
  const isoAgo = (minutes) => new Date(now - minutes * 60000).toISOString();

  const notifications = [];
  const deliveries = [];
  let nextNotificationId = 1;
  let nextDeliveryId = 1;

  const pushSeed = (item) => {
    const id = nextNotificationId++;
    notifications.push({
      id,
      organization: primaryOrg.id,
      recipient: item.recipient,
      sender: item.sender,
      notification_type: item.notification_type,
      category: item.category,
      title: item.title,
      message: item.message,
      related_object_type: item.related_object_type,
      related_object_id: String(item.related_object_id || ''),
      action_url: item.action_url,
      priority: item.priority || 'NORMAL',
      is_read: Boolean(item.is_read),
      read_at: item.is_read ? isoAgo(item.minutesAgo - 1) : null,
      is_archived: false,
      archived_at: null,
      dedup_key: item.dedup_key || null,
      created_at: isoAgo(item.minutesAgo),
    });
    deliveries.push({
      id: nextDeliveryId++,
      notification: id,
      delivery_channel: 'IN_APP',
      status: 'SENT',
      attempts: 1,
      last_attempt_at: isoAgo(item.minutesAgo),
      delivered_at: isoAgo(item.minutesAgo),
      error_message: '',
      created_at: isoAgo(item.minutesAgo),
    });
  };

  if (alex && firstTask) {
    pushSeed({
      recipient: alex.id,
      sender: priya?.id || null,
      notification_type: 'TASK_ASSIGNED',
      category: 'TASK',
      title: `Task assigned: ${firstTask.task_key}`,
      message: `${firstTask.title} is assigned to your active queue.`,
      related_object_type: 'task',
      related_object_id: firstTask.id,
      action_url: `/tasks/${firstTask.id}`,
      priority: 'HIGH',
      is_read: false,
      dedup_key: `seed:task:${firstTask.id}:${alex.id}`,
      minutesAgo: 18,
    });
  }

  if (alex && firstMeeting) {
    pushSeed({
      recipient: alex.id,
      sender: marcus?.id || null,
      notification_type: 'MEETING_INVITATION',
      category: 'MEETING',
      title: `Meeting scheduled: ${firstMeeting.title}`,
      message: `Review the agenda and confirm your RSVP for ${firstMeeting.title}.`,
      related_object_type: 'meeting',
      related_object_id: firstMeeting.id,
      action_url: `/calendar/events/${firstMeeting.id}`,
      priority: 'NORMAL',
      is_read: false,
      dedup_key: `seed:meeting:${firstMeeting.id}:${alex.id}`,
      minutesAgo: 55,
    });
  }

  if (alex && firstProj) {
    pushSeed({
      recipient: alex.id,
      sender: priya?.id || null,
      notification_type: 'PROJECT_STATUS_CHANGED',
      category: 'PROJECT',
      title: `Project update: ${firstProj.name}`,
      message: `Project ${firstProj.project_key} milestones and schedule are synced.`,
      related_object_type: 'project',
      related_object_id: firstProj.id,
      action_url: `/projects/${firstProj.id}`,
      priority: 'NORMAL',
      is_read: false,
      dedup_key: `seed:project:${firstProj.id}:${alex.id}`,
      minutesAgo: 140,
    });
  }

  if (alex) {
    pushSeed({
      recipient: alex.id,
      sender: null,
      notification_type: 'ORGANIZATION_ANNOUNCEMENT',
      category: 'ORGANIZATION',
      title: 'Workspace schedule & calendar active',
      message: 'Calendar, meetings, task deadlines, and milestone tracking are live.',
      related_object_type: 'organization',
      related_object_id: primaryOrg.id,
      action_url: '/calendar',
      priority: 'LOW',
      is_read: true,
      dedup_key: `seed:org:${primaryOrg.id}:${alex.id}`,
      minutesAgo: 420,
    });
  }

  return {
    nextNotificationId,
    nextPreferenceId: 1,
    nextDeliveryId,
    notifications,
    preferences: [],
    deliveries,
  };
}

export function createNotificationsStore(
  organizationsStore,
  teamsStore,
  projectsStore,
  tasksStore,
  calendarStore,
  { filePath = DEFAULT_NOTIFICATIONS_FILE } = {}
) {
  let state;
  let wsNotifier = null;

  function setWsNotifier(notifier) {
    wsNotifier = notifier;
  }

  function save() {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(state, null, 2), 'utf-8');
  }

  function load() {
    if (fs.existsSync(filePath)) {
      try {
        return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      } catch {
        // Fall through to seed
      }
    }
    const seeded = buildSeedState(organizationsStore, projectsStore, tasksStore, calendarStore);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(seeded, null, 2), 'utf-8');
    return seeded;
  }

  function resolveActor(actorId = null, requestedOrgId = null) {
    const numericId = Number(actorId);
    if (Number.isFinite(numericId) && numericId > 0) {
      const member = organizationsStore.getRawMembershipById(numericId);
      if (member) {
        if (requestedOrgId && Number(requestedOrgId) !== member.organization) {
          throw new ApiError(403, 'Cross-organization notification access is forbidden.');
        }
        return member;
      }
      throw new ApiError(403, 'Actor membership not found.');
    }
    const orgs = organizationsStore.listOrganizations().results || [];
    const targetOrg = requestedOrgId ? Number(requestedOrgId) : orgs[0]?.id;
    const members = targetOrg ? organizationsStore.getRawMembersByOrganization(targetOrg) : [];
    if (!members.length) {
      throw new ApiError(403, 'No active organization membership available.');
    }
    return members[0];
  }

  function getOrCreatePreference(memberId, category) {
    let pref = state.preferences.find(
      (p) => p.organization_membership === memberId && p.category === category
    );
    if (!pref) {
      pref = {
        id: state.nextPreferenceId++,
        organization_membership: memberId,
        category,
        in_app_enabled: true,
        email_enabled: DEFAULT_EMAIL_CATEGORIES.has(category),
        push_enabled: false,
        updated_at: new Date().toISOString(),
      };
      state.preferences.push(pref);
    }
    return pref;
  }

  function getAllPreferences(memberId) {
    return NOTIFICATION_CATEGORIES.map((cat) => {
      const p = getOrCreatePreference(memberId, cat);
      return {
        id: p.id,
        category: p.category,
        in_app_enabled: p.in_app_enabled,
        email_enabled: p.email_enabled,
        updated_at: p.updated_at,
      };
    });
  }

  function getUnreadCount(memberId) {
    return state.notifications.filter(
      (n) => n.recipient === memberId && !n.is_read && !n.is_archived
    ).length;
  }

  function enrichNotification(n) {
    const sender = n.sender ? organizationsStore.getRawMembershipById(n.sender) : null;
    const deliveries = state.deliveries.filter((d) => d.notification === n.id);
    return {
      ...n,
      sender_name: sender ? sender.full_name || sender.name || 'Member' : 'System',
      deliveries,
    };
  }

  function getNotificationOrThrow(id) {
    const n = state.notifications.find((row) => row.id === Number(id));
    if (!n) throw new ApiError(404, 'Notification not found.');
    return n;
  }

  function assertOwns(n, actor) {
    if (n.organization !== actor.organization) {
      throw new ApiError(403, 'Cross-organization notification access is forbidden.');
    }
    if (n.recipient !== actor.id) {
      throw new ApiError(403, 'You can only access or modify your own notifications.');
    }
  }

  function createNotification({
    organization,
    recipient,
    sender = null,
    notification_type,
    category = 'SYSTEM',
    title,
    message = '',
    related_object_type = '',
    related_object_id = '',
    action_url = '',
    priority = 'NORMAL',
    dedup_key = null,
    allow_self = false,
    queue_email = true,
  }) {
    const recipientMember = organizationsStore.getRawMembershipById(Number(recipient));
    if (!recipientMember) return null;
    if (recipientMember.organization !== Number(organization)) return null;
    if (recipientMember.status && recipientMember.status !== 'active') return null;
    if (!allow_self && sender && Number(sender) === recipientMember.id) return null;

    const safeCat = NOTIFICATION_CATEGORIES.includes(category) ? category : 'SYSTEM';
    const safePriority = NOTIFICATION_PRIORITIES.includes(priority) ? priority : 'NORMAL';
    const safeUrl = validateSafeActionUrl(action_url);
    const pref = getOrCreatePreference(recipientMember.id, safeCat);

    if (!pref.in_app_enabled && !(queue_email && pref.email_enabled)) {
      return null;
    }

    if (dedup_key) {
      const existing = state.notifications.find(
        (n) => n.recipient === recipientMember.id && n.dedup_key === dedup_key
      );
      if (existing) return enrichNotification(existing);
    }

    const now = new Date().toISOString();
    const record = {
      id: state.nextNotificationId++,
      organization: Number(organization),
      recipient: recipientMember.id,
      sender: sender ? Number(sender) : null,
      notification_type: String(notification_type || 'SYSTEM_ALERT'),
      category: safeCat,
      title: String(title || '').slice(0, 180),
      message: String(message || ''),
      related_object_type: String(related_object_type || '').slice(0, 60),
      related_object_id: String(related_object_id || '').slice(0, 60),
      action_url: safeUrl,
      priority: safePriority,
      is_read: false,
      read_at: null,
      is_archived: false,
      archived_at: null,
      dedup_key: dedup_key || null,
      created_at: now,
    };
    state.notifications.unshift(record);

    state.deliveries.push({
      id: state.nextDeliveryId++,
      notification: record.id,
      delivery_channel: 'IN_APP',
      status: pref.in_app_enabled ? 'SENT' : 'SKIPPED',
      attempts: pref.in_app_enabled ? 1 : 0,
      last_attempt_at: pref.in_app_enabled ? now : null,
      delivered_at: pref.in_app_enabled ? now : null,
      error_message: '',
      created_at: now,
    });

    if (queue_email && pref.email_enabled) {
      state.deliveries.push({
        id: state.nextDeliveryId++,
        notification: record.id,
        delivery_channel: 'EMAIL',
        status: 'SKIPPED',
        attempts: 0,
        last_attempt_at: null,
        delivered_at: null,
        error_message: 'SMTP/Celery email worker runs in Django backend.',
        created_at: now,
      });
    }

    save();
    const enriched = enrichNotification(record);
    if (pref.in_app_enabled && wsNotifier) {
      wsNotifier.sendToRecipient(recipientMember.id, 'notification.created', {
        notification: enriched,
        unread_count: getUnreadCount(recipientMember.id),
      });
    }
    return enriched;
  }

  function listNotifications(params = {}, actorId = null, { archivedOnly = false } = {}) {
    const actor = resolveActor(actorId, params.organization || null);
    let rows = state.notifications.filter(
      (n) =>
        n.organization === actor.organization &&
        n.recipient === actor.id &&
        (archivedOnly ? n.is_archived : !n.is_archived)
    );

    if (params.category && NOTIFICATION_CATEGORIES.includes(String(params.category).toUpperCase())) {
      const cat = String(params.category).toUpperCase();
      rows = rows.filter((n) => n.category === cat);
    }
    if (params.is_read === 'true') rows = rows.filter((n) => n.is_read);
    if (params.is_read === 'false') rows = rows.filter((n) => !n.is_read);
    if (params.search) {
      const q = String(params.search).trim().toLowerCase();
      rows = rows.filter(
        (n) =>
          n.title.toLowerCase().includes(q) || n.message.toLowerCase().includes(q)
      );
    }

    const priorityRank = { URGENT: 4, HIGH: 3, NORMAL: 2, LOW: 1 };
    const sort = String(params.sort || '-created_at');
    rows = rows.slice().sort((a, b) => {
      if (sort === 'created_at') return a.created_at.localeCompare(b.created_at);
      if (sort === '-priority') return (priorityRank[b.priority] || 0) - (priorityRank[a.priority] || 0);
      if (sort === 'priority') return (priorityRank[a.priority] || 0) - (priorityRank[b.priority] || 0);
      return b.created_at.localeCompare(a.created_at);
    });

    const pageSize = Math.min(Math.max(Number(params.page_size) || 20, 1), 100);
    const offset = Math.max(Number(params.offset) || 0, 0);
    const total = rows.length;
    const sliced = rows.slice(offset, offset + pageSize).map(enrichNotification);

    return {
      count: total,
      unread_count: getUnreadCount(actor.id),
      results: sliced,
    };
  }

  function buildActivityFeed(params = {}, actorId = null) {
    const actor = resolveActor(actorId, params.organization || null);
    const orgId = actor.organization;
    const catFilter = String(params.category || '').trim().toUpperCase();
    const projectId = params.project_id ? Number(params.project_id) : null;
    const teamId = params.team_id ? Number(params.team_id) : null;
    const userId = params.user_id ? Number(params.user_id) : null;
    const startDate = params.start ? String(params.start).slice(0, 10) : null;
    const endDate = params.end ? String(params.end).slice(0, 10) : null;

    if (startDate && endDate && endDate < startDate) {
      throw new ApiError(400, 'End date cannot be earlier than start date.');
    }

    const inDate = (iso) => {
      const day = String(iso || '').slice(0, 10);
      if (startDate && day < startDate) return false;
      if (endDate && day > endDate) return false;
      return true;
    };

    const items = [];

    // 1. Organization activities (from existing store)
    if ((!catFilter || catFilter === 'ORGANIZATION') && !projectId && !teamId) {
      try {
        const orgRes = organizationsStore.getActivities
          ? organizationsStore.getActivities(orgId)
          : { results: [] };
        for (const a of orgRes.results || []) {
          if (!inDate(a.created_at)) continue;
          items.push({
            id: `org_act_${a.id}`,
            category: 'ORGANIZATION',
            action: a.action,
            description: a.description,
            actor_name: a.actor_name || 'Workspace Admin',
            actor_id: null,
            related_object_type: 'organization',
            related_object_id: String(orgId),
            action_url: '/organization',
            created_at: a.created_at,
          });
        }
      } catch {
        // Optional org activity getter
      }
    }

    // 2. Team activities (from existing teamsStore)
    if ((!catFilter || catFilter === 'TEAM') && !projectId) {
      const teams = teamsStore.getRawTeamsByOrganization(orgId);
      for (const team of teams) {
        if (teamId && team.id !== teamId) continue;
        try {
          const teamDetail = teamsStore.getTeam(team.id);
          for (const a of teamDetail.recent_activities || []) {
            if (!inDate(a.created_at)) continue;
            items.push({
              id: `team_act_${team.id}_${a.id}`,
              category: 'TEAM',
              action: a.action,
              description: a.description,
              actor_name: a.actor_name || 'Team Lead',
              actor_id: null,
              related_object_type: 'team',
              related_object_id: String(team.id),
              action_url: `/teams/${team.id}`,
              created_at: a.created_at,
            });
          }
        } catch {
          // Skip unavailable team
        }
      }
    }

    // 3. Project activities (from existing projectsStore)
    if ((!catFilter || catFilter === 'PROJECT') && !teamId) {
      const projects = projectsStore.getRawProjectsByOrganization(orgId);
      for (const proj of projects) {
        if (projectId && proj.id !== projectId) continue;
        try {
          const projActs = projectsStore.getActivities(proj.id).results || [];
          for (const a of projActs) {
            if (!inDate(a.created_at)) continue;
            if (userId && Number(a.actor) !== userId) continue;
            items.push({
              id: `proj_act_${proj.id}_${a.id}`,
              category: 'PROJECT',
              action: a.action,
              description: a.description,
              actor_name: a.actor_name || 'Project Manager',
              actor_id: a.actor || null,
              related_object_type: 'project',
              related_object_id: String(proj.id),
              action_url: `/projects/${proj.id}`,
              created_at: a.created_at,
            });
          }
        } catch {
          // Skip unavailable project
        }
      }
    }

    // 4. Task activities (from existing tasksStore)
    if (!catFilter || catFilter === 'TASK') {
      try {
        const tasks = tasksStore.listTasks({
          organization: orgId,
          project: projectId || undefined,
          team: teamId || undefined,
          pageSize: 50,
        }).results || [];
        for (const task of tasks) {
          const acts = tasksStore.listActivities(task.id).results || [];
          for (const a of acts) {
            if (!inDate(a.created_at)) continue;
            if (userId && Number(a.actor) !== userId) continue;
            items.push({
              id: `task_act_${task.id}_${a.id}`,
              category: 'TASK',
              action: a.action,
              description: `${task.task_key}: ${a.description}`,
              actor_name: a.actor_details?.full_name || 'TeamFlow Member',
              actor_id: a.actor || null,
              related_object_type: 'task',
              related_object_id: String(task.id),
              action_url: `/tasks/${task.id}`,
              created_at: a.created_at,
            });
          }
        }
      } catch {
        // Optional task activities
      }
    }

    // 5. Calendar / Meeting activity (from existing calendarStore)
    if (!catFilter || catFilter === 'CALENDAR' || catFilter === 'MEETING') {
      try {
        const events = calendarStore.listEvents(
          {
            organization: orgId,
            include_integrations: 'false',
            project_id: projectId || undefined,
            team_id: teamId || undefined,
          },
          actor.id
        ).results || [];
        const seen = new Set();
        for (const ev of events) {
          if (seen.has(ev.id)) continue;
          seen.add(ev.id);
          const isMeeting = ev.event_type === 'MEETING';
          if (catFilter === 'MEETING' && !isMeeting) continue;
          if (catFilter === 'CALENDAR' && isMeeting) continue;
          if (userId && Number(ev.created_by) !== userId) continue;
          if (!inDate(ev.updated_at || ev.created_at)) continue;
          items.push({
            id: `event_act_${ev.id}`,
            category: isMeeting ? 'MEETING' : 'CALENDAR',
            action: ev.status === 'CANCELLED' ? 'meeting_cancelled' : 'event_scheduled',
            description: `${ev.title} (${ev.status})`,
            actor_name: ev.created_by_detail?.full_name || 'Organizer',
            actor_id: ev.created_by || null,
            related_object_type: isMeeting ? 'meeting' : 'event',
            related_object_id: String(ev.id),
            action_url: `/calendar/events/${ev.id}`,
            created_at: ev.updated_at || ev.created_at,
          });
        }
      } catch {
        // Optional calendar activities
      }
    }

    items.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    const pageSize = Math.min(Math.max(Number(params.page_size) || 25, 1), 100);
    const offset = Math.max(Number(params.offset) || 0, 0);
    return {
      count: items.length,
      results: items.slice(offset, offset + pageSize),
    };
  }

  state = load();

  return {
    setWsNotifier,
    resolveActor,
    createNotification,
    listNotifications,
    getUnreadCount: (actorId = null) => {
      const actor = resolveActor(actorId);
      return { unread_count: getUnreadCount(actor.id) };
    },
    getNotification(id, actorId = null) {
      const n = getNotificationOrThrow(id);
      const actor = resolveActor(actorId, n.organization);
      assertOwns(n, actor);
      return enrichNotification(n);
    },
    deleteNotification(id, actorId = null) {
      const n = getNotificationOrThrow(id);
      const actor = resolveActor(actorId, n.organization);
      assertOwns(n, actor);
      state.notifications = state.notifications.filter((row) => row.id !== n.id);
      state.deliveries = state.deliveries.filter((d) => d.notification !== n.id);
      save();
      const unread = getUnreadCount(actor.id);
      if (wsNotifier) {
        wsNotifier.sendToRecipient(actor.id, 'notification.unread_count', {
          unread_count: unread,
        });
      }
    },
    markRead(id, actorId = null) {
      const n = getNotificationOrThrow(id);
      const actor = resolveActor(actorId, n.organization);
      assertOwns(n, actor);
      if (!n.is_read) {
        n.is_read = true;
        n.read_at = new Date().toISOString();
        save();
      }
      const unread = getUnreadCount(actor.id);
      if (wsNotifier) {
        wsNotifier.sendToRecipient(actor.id, 'notification.updated', {
          notification_id: n.id,
          is_read: true,
          unread_count: unread,
        });
      }
      return { notification: enrichNotification(n), unread_count: unread };
    },
    markAllRead(actorId = null) {
      const actor = resolveActor(actorId);
      const now = new Date().toISOString();
      let updated = 0;
      for (const n of state.notifications) {
        if (n.organization === actor.organization && n.recipient === actor.id && !n.is_read && !n.is_archived) {
          n.is_read = true;
          n.read_at = now;
          updated += 1;
        }
      }
      if (updated > 0) save();
      if (wsNotifier) {
        wsNotifier.sendToRecipient(actor.id, 'notification.read_all', { unread_count: 0 });
      }
      return { updated, unread_count: 0 };
    },
    archiveNotification(id, actorId = null) {
      const n = getNotificationOrThrow(id);
      const actor = resolveActor(actorId, n.organization);
      assertOwns(n, actor);
      const now = new Date().toISOString();
      n.is_archived = true;
      n.archived_at = now;
      if (!n.is_read) {
        n.is_read = true;
        n.read_at = now;
      }
      save();
      const unread = getUnreadCount(actor.id);
      if (wsNotifier) {
        wsNotifier.sendToRecipient(actor.id, 'notification.updated', {
          notification_id: n.id,
          is_archived: true,
          unread_count: unread,
        });
      }
      return { notification: enrichNotification(n), unread_count: unread };
    },
    clearRead(actorId = null) {
      const actor = resolveActor(actorId);
      const before = state.notifications.length;
      const removedIds = new Set(
        state.notifications
          .filter(
            (n) =>
              n.organization === actor.organization &&
              n.recipient === actor.id &&
              n.is_read &&
              !n.is_archived
          )
          .map((n) => n.id)
      );
      state.notifications = state.notifications.filter((n) => !removedIds.has(n.id));
      state.deliveries = state.deliveries.filter((d) => !removedIds.has(d.notification));
      save();
      return { deleted: before - state.notifications.length };
    },
    getPreferences(actorId = null) {
      const actor = resolveActor(actorId);
      const results = getAllPreferences(actor.id);
      save();
      return { results };
    },
    updatePreferences(payload = {}, actorId = null) {
      const actor = resolveActor(actorId);
      const items = Array.isArray(payload.preferences) ? payload.preferences : [payload];
      for (const item of items) {
        const cat = String(item?.category || '').toUpperCase();
        if (!NOTIFICATION_CATEGORIES.includes(cat)) {
          throw new ApiError(400, `Invalid notification category: ${cat}`);
        }
        const pref = getOrCreatePreference(actor.id, cat);
        if (typeof item.in_app_enabled === 'boolean') pref.in_app_enabled = item.in_app_enabled;
        if (typeof item.email_enabled === 'boolean') pref.email_enabled = item.email_enabled;
        pref.updated_at = new Date().toISOString();
      }
      save();
      return { results: getAllPreferences(actor.id) };
    },
    buildActivityFeed,
  };
}
