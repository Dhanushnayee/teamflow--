import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ApiError } from './organizationsStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_CHAT_FILE = path.resolve(__dirname, '..', 'data', 'chat.store.json');
const DEFAULT_CHAT_UPLOADS_DIR = path.resolve(__dirname, '..', 'data', 'chat_uploads');

export const CONVERSATION_TYPES = ['DIRECT', 'GROUP', 'PROJECT_CHANNEL', 'TEAM_CHANNEL'];
export const MESSAGE_TYPES = ['TEXT', 'FILE', 'IMAGE', 'SYSTEM'];
export const PARTICIPANT_ROLES = ['admin', 'member'];

export const ALLOWED_CHAT_EXTENSIONS = new Set([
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

export const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp']);
export const MAX_CHAT_ATTACHMENT_BYTES = 5 * 1024 * 1024; // 5 MB

export function computeDirectKey(memberAId, memberBId) {
  const [low, high] = [Number(memberAId), Number(memberBId)].sort((a, b) => a - b);
  return crypto.createHash('sha256').update(`direct:${low}:${high}`).digest('hex').slice(0, 32);
}

function detectMimeFromBuffer(buffer, filename) {
  const ext = path.extname(filename || '').toLowerCase();
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'image/png';
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (buffer.length >= 6) {
    const ascii6 = buffer.subarray(0, 6).toString('ascii');
    if (ascii6 === 'GIF87a' || ascii6 === 'GIF89a') return 'image/gif';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  ) {
    if (ext === '.docx') {
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    }
    if (ext === '.xlsx') {
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    }
    return 'application/zip';
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0
  ) {
    return ext === '.xls' ? 'application/vnd.ms-excel' : 'application/msword';
  }

  if (['.txt', '.md', '.csv', '.json'].includes(ext)) {
    const sample = buffer.subarray(0, Math.min(buffer.length, 2048));
    if (sample.includes(0)) {
      throw new ApiError(400, 'Text attachment appears to contain binary content.');
    }
    const textMap = {
      '.txt': 'text/plain',
      '.md': 'text/markdown',
      '.csv': 'text/csv',
      '.json': 'application/json',
    };
    return textMap[ext] || 'text/plain';
  }

  throw new ApiError(400, `File contents do not match an allowed format for '${ext}'.`);
}

function buildSeedState(organizationsStore, teamsStore, projectsStore) {
  const orgsData = organizationsStore.listOrganizations();
  const primaryOrg =
    orgsData.results.find((o) => o.id === 1) ||
    orgsData.results[orgsData.results.length - 1];

  if (!primaryOrg) {
    return {
      nextConversationId: 1,
      nextParticipantId: 1,
      nextMessageId: 1,
      nextReceiptId: 1,
      nextAttachmentId: 1,
      conversations: [],
      participants: [],
      messages: [],
      receipts: [],
      attachments: [],
    };
  }

  const orgMembers = organizationsStore.getRawMembersByOrganization(primaryOrg.id);
  const byCode = (code) => orgMembers.find((m) => m.employee_id === code)?.id || null;
  const alex = byCode('TF-1001') || orgMembers[0]?.id;
  const priya = byCode('TF-1002') || orgMembers[1]?.id;
  const marcus = byCode('TF-1003') || orgMembers[2]?.id;
  const elena = byCode('TF-1004') || orgMembers[3]?.id;
  const david = byCode('TF-1005') || orgMembers[4]?.id;
  const sofia = byCode('TF-1006') || orgMembers[5]?.id;
  const rohan = byCode('TF-1007') || orgMembers[6]?.id;

  const orgTeams = teamsStore.getRawTeamsByOrganization(primaryOrg.id);
  const orgProjects = projectsStore.getRawProjectsByOrganization(primaryOrg.id);
  const team1 = orgTeams[0] || null;
  const team2 = orgTeams[1] || null;
  const proj1 = orgProjects[0] || null;
  const proj2 = orgProjects[1] || null;

  const minutesAgo = (m) => new Date(Date.now() - m * 60000).toISOString();

  const conversations = [];
  const participants = [];
  const messages = [];
  const receipts = [];
  let cId = 1;
  let pId = 1;
  let mId = 1;
  let rId = 1;

  const addParticipants = (convId, memberIds, adminIds = []) => {
    const seen = new Set();
    for (const mid of memberIds.filter(Boolean)) {
      if (seen.has(mid)) continue;
      seen.add(mid);
      participants.push({
        id: pId++,
        conversation: convId,
        organization_membership: mid,
        role: adminIds.includes(mid) ? 'admin' : 'member',
        joined_at: minutesAgo(240),
        last_read_at: mid === alex ? minutesAgo(35) : minutesAgo(15),
        is_muted: false,
        is_active: true,
      });
    }
  };

  // 1. Direct Message: Alex <-> Priya
  if (alex && priya) {
    const id = cId++;
    conversations.push({
      id,
      organization: primaryOrg.id,
      conversation_type: 'DIRECT',
      name: '',
      description: '',
      direct_key: computeDirectKey(alex, priya),
      created_by: alex,
      related_project: null,
      related_team: null,
      is_active: true,
      created_at: minutesAgo(420),
      updated_at: minutesAgo(8),
    });
    addParticipants(id, [alex, priya]);
    const msg1 = {
      id: mId++,
      conversation: id,
      sender: priya,
      message_type: 'TEXT',
      content: 'Hey Alex, the responsive chat layout spec is ready for your quick review.',
      edited_at: null,
      deleted_at: null,
      created_at: minutesAgo(58),
      updated_at: minutesAgo(58),
    };
    const msg2 = {
      id: mId++,
      conversation: id,
      sender: alex,
      message_type: 'TEXT',
      content: 'Looks great! Make sure mobile drawer transitions stay smooth and independent scrolling works cleanly.',
      edited_at: null,
      deleted_at: null,
      created_at: minutesAgo(44),
      updated_at: minutesAgo(44),
    };
    const msg3 = {
      id: mId++,
      conversation: id,
      sender: priya,
      message_type: 'TEXT',
      content: 'Just pushed the WebSocket reconnect guard so duplicate messages never appear after a drop.',
      edited_at: null,
      deleted_at: null,
      created_at: minutesAgo(8),
      updated_at: minutesAgo(8),
    };
    messages.push(msg1, msg2, msg3);
    receipts.push({ id: rId++, message: msg2.id, organization_membership: priya, read_at: minutesAgo(40) });
  }

  // 2. Direct Message: Alex <-> Marcus
  if (alex && marcus) {
    const id = cId++;
    conversations.push({
      id,
      organization: primaryOrg.id,
      conversation_type: 'DIRECT',
      name: '',
      description: '',
      direct_key: computeDirectKey(alex, marcus),
      created_by: marcus,
      related_project: null,
      related_team: null,
      is_active: true,
      created_at: minutesAgo(380),
      updated_at: minutesAgo(62),
    });
    addParticipants(id, [alex, marcus]);
    const msg = {
      id: mId++,
      conversation: id,
      sender: marcus,
      message_type: 'TEXT',
      content: 'Redis channel layer config and ASGI routing are committed in backend/config/asgi.py.',
      edited_at: null,
      deleted_at: null,
      created_at: minutesAgo(62),
      updated_at: minutesAgo(62),
    };
    messages.push(msg);
  }

  // 3. Group Conversation
  if (alex) {
    const id = cId++;
    conversations.push({
      id,
      organization: primaryOrg.id,
      conversation_type: 'GROUP',
      name: 'Release Readiness',
      description: 'Cross-functional launch checklist, QA sign-off, and rollout coordination.',
      direct_key: null,
      created_by: alex,
      related_project: null,
      related_team: null,
      is_active: true,
      created_at: minutesAgo(600),
      updated_at: minutesAgo(22),
    });
    addParticipants(id, [alex, priya, marcus, elena, david, rohan], [alex, rohan]);
    messages.push(
      {
        id: mId++,
        conversation: id,
        sender: alex,
        message_type: 'SYSTEM',
        content: 'Alex Rivera created #Release Readiness.',
        edited_at: null,
        deleted_at: null,
        created_at: minutesAgo(600),
        updated_at: minutesAgo(600),
      },
      {
        id: mId++,
        conversation: id,
        sender: elena,
        message_type: 'TEXT',
        content: 'Design tokens match the existing deep navy sidebar and slate canvas across desktop and mobile.',
        edited_at: null,
        deleted_at: null,
        created_at: minutesAgo(95),
        updated_at: minutesAgo(95),
      },
      {
        id: mId++,
        conversation: id,
        sender: david,
        message_type: 'TEXT',
        content: 'Automated checks for attachment MIME validation and duplicate DM prevention are passing.',
        edited_at: null,
        deleted_at: null,
        created_at: minutesAgo(22),
        updated_at: minutesAgo(22),
      }
    );
  }

  // 4. Project Channel
  if (alex && proj1) {
    const id = cId++;
    conversations.push({
      id,
      organization: primaryOrg.id,
      conversation_type: 'PROJECT_CHANNEL',
      name: `${proj1.project_key.toLowerCase()}-general`,
      description: `Discussion channel for ${proj1.name} milestones, architecture, and blockers.`,
      direct_key: null,
      created_by: alex,
      related_project: proj1.id,
      related_team: null,
      is_active: true,
      created_at: minutesAgo(900),
      updated_at: minutesAgo(14),
    });
    addParticipants(id, [alex, priya, marcus, sofia, rohan], [alex]);
    messages.push(
      {
        id: mId++,
        conversation: id,
        sender: alex,
        message_type: 'SYSTEM',
        content: `Channel linked to project ${proj1.name} (${proj1.project_key}).`,
        edited_at: null,
        deleted_at: null,
        created_at: minutesAgo(900),
        updated_at: minutesAgo(900),
      },
      {
        id: mId++,
        conversation: id,
        sender: rohan,
        message_type: 'TEXT',
        content: 'Next milestone checkpoint is Thursday at 10:00 AM. Drop any open risks here beforehand.',
        edited_at: null,
        deleted_at: null,
        created_at: minutesAgo(14),
        updated_at: minutesAgo(14),
      }
    );
  }

  if (alex && proj2) {
    const id = cId++;
    conversations.push({
      id,
      organization: primaryOrg.id,
      conversation_type: 'PROJECT_CHANNEL',
      name: `${proj2.project_key.toLowerCase()}-delivery`,
      description: `Sprint updates and review notes for ${proj2.name}.`,
      direct_key: null,
      created_by: alex,
      related_project: proj2.id,
      related_team: null,
      is_active: true,
      created_at: minutesAgo(750),
      updated_at: minutesAgo(180),
    });
    addParticipants(id, [alex, elena, david, rohan], [alex]);
    messages.push({
      id: mId++,
      conversation: id,
      sender: elena,
      message_type: 'TEXT',
      content: 'Uploaded updated interaction specs for review in the next design critique.',
      edited_at: null,
      deleted_at: null,
      created_at: minutesAgo(180),
      updated_at: minutesAgo(180),
    });
  }

  // 5. Team Channels
  if (alex && team1) {
    const id = cId++;
    let teamMembers = [];
    try {
      const data = teamsStore.listMembers(team1.id);
      teamMembers = (data.results || []).map((m) => m.organization_membership);
    } catch {
      teamMembers = [alex, marcus, sofia];
    }
    conversations.push({
      id,
      organization: primaryOrg.id,
      conversation_type: 'TEAM_CHANNEL',
      name: team1.slug || 'core-platform',
      description: team1.description || `Team channel for ${team1.name}.`,
      direct_key: null,
      created_by: marcus || alex,
      related_project: null,
      related_team: team1.id,
      is_active: true,
      created_at: minutesAgo(1000),
      updated_at: minutesAgo(48),
    });
    addParticipants(id, [alex, marcus, sofia, ...teamMembers], [alex, marcus]);
    messages.push({
      id: mId++,
      conversation: id,
      sender: marcus || alex,
      message_type: 'TEXT',
      content: 'Morning standup note: keep WebSocket payloads compact and always persist before broadcasting.',
      edited_at: null,
      deleted_at: null,
      created_at: minutesAgo(48),
      updated_at: minutesAgo(48),
    });
  }

  if (alex && team2) {
    const id = cId++;
    let teamMembers = [];
    try {
      const data = teamsStore.listMembers(team2.id);
      teamMembers = (data.results || []).map((m) => m.organization_membership);
    } catch {
      teamMembers = [alex, priya];
    }
    conversations.push({
      id,
      organization: primaryOrg.id,
      conversation_type: 'TEAM_CHANNEL',
      name: team2.slug || 'frontend-squad',
      description: team2.description || `Team channel for ${team2.name}.`,
      direct_key: null,
      created_by: priya || alex,
      related_project: null,
      related_team: team2.id,
      is_active: true,
      created_at: minutesAgo(850),
      updated_at: minutesAgo(110),
    });
    addParticipants(id, [alex, priya, elena, ...teamMembers], [alex, priya]);
    messages.push({
      id: mId++,
      conversation: id,
      sender: priya || alex,
      message_type: 'TEXT',
      content: 'Reminder: Shift + Enter adds a newline in the message composer, Enter sends immediately.',
      edited_at: null,
      deleted_at: null,
      created_at: minutesAgo(110),
      updated_at: minutesAgo(110),
    });
  }

  return {
    nextConversationId: cId,
    nextParticipantId: pId,
    nextMessageId: mId,
    nextReceiptId: rId,
    nextAttachmentId: 1,
    conversations,
    participants,
    messages,
    receipts,
    attachments: [],
  };
}

export function createChatStore(
  organizationsStore,
  teamsStore,
  projectsStore,
  {
    filePath = DEFAULT_CHAT_FILE,
    uploadsDir = DEFAULT_CHAT_UPLOADS_DIR,
    persist = true,
  } = {}
) {
  let state;

  function load() {
    if (persist && fs.existsSync(filePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (parsed && Array.isArray(parsed.conversations)) {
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

  function memberSummary(memberId) {
    const m = organizationsStore.getRawMembershipById(memberId);
    if (!m) return null;
    return {
      id: m.id,
      organization: m.organization,
      employee_id: m.employee_id,
      full_name: m.full_name,
      email: m.email,
      job_title: m.job_title,
      department: m.department,
      role: m.role,
      status: m.status,
    };
  }

  function resolveActor(actorId, orgId = null) {
    const numActor = Number(actorId);
    if (Number.isFinite(numActor) && numActor > 0) {
      const m = organizationsStore.getRawMembershipById(numActor);
      if (!m) {
        throw new ApiError(403, 'Acting member was not found.');
      }
      if (orgId != null && m.organization !== Number(orgId)) {
        throw new ApiError(403, 'Cross-organization access is forbidden.');
      }
      return m;
    }
    const targetOrgId = orgId != null ? Number(orgId) : 1;
    const members = organizationsStore.getRawMembersByOrganization(targetOrgId);
    if (members.length === 0) {
      throw new ApiError(403, 'No active organization membership available.');
    }
    return members[0];
  }

  function getConversationOrThrow(convId) {
    const idNum = Number(convId);
    const conv = state.conversations.find((c) => c.id === idNum);
    if (!conv || !conv.is_active) {
      throw new ApiError(404, 'Conversation not found.');
    }
    return conv;
  }

  function getActiveParticipant(convId, memberId) {
    return (
      state.participants.find(
        (p) =>
          p.conversation === Number(convId) &&
          p.organization_membership === Number(memberId) &&
          p.is_active
      ) || null
    );
  }

  function assertAccess(conv, actor) {
    if (actor.organization !== conv.organization) {
      throw new ApiError(403, 'Cross-organization conversation access is forbidden.');
    }
    if (conv.conversation_type === 'TEAM_CHANNEL' && conv.related_team) {
      const isOrgAdmin = actor.role === 'organization_admin';
      if (!isOrgAdmin) {
        let inTeam = false;
        try {
          const teamData = teamsStore.listMembers(conv.related_team);
          inTeam = (teamData.results || []).some(
            (tm) => tm.organization_membership === actor.id
          );
        } catch {
          inTeam = false;
        }
        if (!inTeam) {
          throw new ApiError(403, 'Only members of the associated team can access this channel.');
        }
      }
    }
    const part = getActiveParticipant(conv.id, actor.id);
    if (!part) {
      throw new ApiError(403, 'You are not an active participant in this conversation.');
    }
    return part;
  }

  function assertCanManage(conv, actor) {
    const part = assertAccess(conv, actor);
    if (conv.conversation_type === 'DIRECT') {
      throw new ApiError(403, 'Participants cannot be modified on a direct conversation.');
    }
    if (
      part.role !== 'admin' &&
      conv.created_by !== actor.id &&
      actor.role !== 'organization_admin'
    ) {
      throw new ApiError(403, 'Only conversation admins or the creator can manage this conversation.');
    }
    return part;
  }

  function enrichAttachment(att) {
    return {
      ...att,
      download_url: `/api/chat/attachments/${att.id}/`,
    };
  }

  function enrichReceipt(rr) {
    const m = organizationsStore.getRawMembershipById(rr.organization_membership);
    return {
      ...rr,
      member_name: m?.full_name || `Member #${rr.organization_membership}`,
    };
  }

  function enrichMessage(msg) {
    const isDeleted = Boolean(msg.deleted_at);
    const replyCount = state.messages.filter(
      (m) => m.parent_message === msg.id && !m.deleted_at
    ).length;
    return {
      ...msg,
      topic: msg.topic || '',
      parent_message: msg.parent_message || null,
      is_pinned: Boolean(msg.is_pinned),
      mentions: Array.isArray(msg.mentions) ? msg.mentions : [],
      linked_file_ids: Array.isArray(msg.linked_file_ids) ? msg.linked_file_ids : [],
      reply_count: replyCount,
      is_deleted: isDeleted,
      content: isDeleted ? 'This message was deleted.' : msg.content,
      sender_detail: msg.sender ? memberSummary(msg.sender) : null,
      attachments: state.attachments
        .filter((a) => a.message === msg.id)
        .map(enrichAttachment),
      read_receipts: state.receipts
        .filter((r) => r.message === msg.id)
        .map(enrichReceipt),
    };
  }

  function enrichParticipant(part) {
    return {
      ...part,
      member: memberSummary(part.organization_membership),
    };
  }

  function unreadCount(convId, participant) {
    return state.messages.filter((m) => {
      if (m.conversation !== convId || m.deleted_at) return false;
      if (m.sender === participant.organization_membership) return false;
      if (!participant.last_read_at) return true;
      return m.created_at > participant.last_read_at;
    }).length;
  }

  function enrichConversation(conv, actor) {
    const parts = state.participants
      .filter((p) => p.conversation === conv.id && p.is_active)
      .map(enrichParticipant);
    const convMessages = state.messages
      .filter((m) => m.conversation === conv.id)
      .sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id);
    const lastMessage = convMessages.length > 0 ? enrichMessage(convMessages[convMessages.length - 1]) : null;
    const myPart = actor ? getActiveParticipant(conv.id, actor.id) : null;
    const project = conv.related_project ? projectsStore.getRawProjectById(conv.related_project) : null;
    const team = conv.related_team ? teamsStore.getRawTeamById(conv.related_team) : null;

    return {
      ...conv,
      created_by_detail: conv.created_by ? memberSummary(conv.created_by) : null,
      related_project_detail: project
        ? {
            id: project.id,
            name: project.name,
            project_key: project.project_key,
            status: project.status,
          }
        : null,
      related_team_detail: team
        ? {
            id: team.id,
            name: team.name,
            department: team.department,
            status: team.status,
          }
        : null,
      participants: parts,
      last_message: lastMessage,
      unread_count: myPart ? unreadCount(conv.id, myPart) : 0,
    };
  }

  state = load();

  return {
    resolveActor,

    canActorAccessConversation(convId, actorId) {
      try {
        const conv = getConversationOrThrow(convId);
        const actor = resolveActor(actorId, conv.organization);
        assertAccess(conv, actor);
        return { allowed: true, actor, conversation: conv };
      } catch {
        return { allowed: false, actor: null, conversation: null };
      }
    },

    listConversations({ organization = null, type = '' } = {}, actorId = null) {
      const actor = resolveActor(actorId, organization);
      const upperType = String(type || '').trim().toUpperCase();
      const results = state.conversations
        .filter((c) => {
          if (!c.is_active || c.organization !== actor.organization) return false;
          if (upperType && CONVERSATION_TYPES.includes(upperType) && c.conversation_type !== upperType) {
            return false;
          }
          try {
            assertAccess(c, actor);
            return true;
          } catch {
            return false;
          }
        })
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at) || b.id - a.id)
        .map((c) => enrichConversation(c, actor));

      return { count: results.length, results };
    },

    getConversation(convId, actorId = null) {
      const conv = getConversationOrThrow(convId);
      const actor = resolveActor(actorId, conv.organization);
      assertAccess(conv, actor);
      return enrichConversation(conv, actor);
    },

    createConversation(payload = {}, actorId = null) {
      const actor = resolveActor(actorId, payload.organization || null);
      const convType = String(payload.conversation_type || '').trim().toUpperCase();
      if (!CONVERSATION_TYPES.includes(convType)) {
        throw new ApiError(400, 'Select a valid conversation type.', {
          conversation_type: 'Invalid conversation type.',
        });
      }

      const rawIds = Array.isArray(payload.participant_ids)
        ? payload.participant_ids.map(Number).filter((n) => Number.isFinite(n) && n > 0)
        : [];
      const memberIds = new Set(rawIds);
      const now = new Date().toISOString();

      if (convType === 'DIRECT') {
        const others = Array.from(memberIds).filter((id) => id !== actor.id);
        if (others.length !== 1) {
          throw new ApiError(400, 'Direct messages require exactly one other recipient.', {
            participant_ids: 'Select one organization member.',
          });
        }
        const target = organizationsStore.getRawMembershipById(others[0]);
        if (!target || target.organization !== actor.organization) {
          throw new ApiError(400, 'Recipient must belong to the same organization.');
        }

        const directKey = computeDirectKey(actor.id, target.id);
        const existing = state.conversations.find(
          (c) =>
            c.organization === actor.organization &&
            c.conversation_type === 'DIRECT' &&
            c.direct_key === directKey
        );
        if (existing) {
          existing.is_active = true;
          for (const mid of [actor.id, target.id]) {
            const p = state.participants.find(
              (row) => row.conversation === existing.id && row.organization_membership === mid
            );
            if (p) p.is_active = true;
            else {
              state.participants.push({
                id: state.nextParticipantId++,
                conversation: existing.id,
                organization_membership: mid,
                role: 'member',
                joined_at: now,
                last_read_at: null,
                is_muted: false,
                is_active: true,
              });
            }
          }
          save();
          return { conversation: enrichConversation(existing, actor), created: false };
        }

        const conv = {
          id: state.nextConversationId++,
          organization: actor.organization,
          conversation_type: 'DIRECT',
          name: '',
          description: '',
          direct_key: directKey,
          created_by: actor.id,
          related_project: null,
          related_team: null,
          is_active: true,
          created_at: now,
          updated_at: now,
        };
        state.conversations.push(conv);
        for (const mid of [actor.id, target.id]) {
          state.participants.push({
            id: state.nextParticipantId++,
            conversation: conv.id,
            organization_membership: mid,
            role: 'member',
            joined_at: now,
            last_read_at: mid === actor.id ? now : null,
            is_muted: false,
            is_active: true,
          });
        }
        save();
        return { conversation: enrichConversation(conv, actor), created: true };
      }

      const name = String(payload.name || '').trim();
      const description = String(payload.description || '').trim();
      if (!name) {
        throw new ApiError(400, 'Conversation or channel name is required.', {
          name: 'Name is required.',
        });
      }

      let relatedProject = null;
      let relatedTeam = null;

      if (convType === 'PROJECT_CHANNEL') {
        const projId = Number(payload.related_project);
        const proj = projectsStore.getRawProjectById(projId);
        if (!proj || proj.organization !== actor.organization) {
          throw new ApiError(400, 'Select a valid project in this organization.', {
            related_project: 'Project not found.',
          });
        }
        relatedProject = proj.id;
        if (memberIds.size === 0) {
          try {
            const pMembers = projectsStore.listMembers(proj.id);
            for (const pm of pMembers.results || []) {
              memberIds.add(pm.organization_membership);
            }
          } catch {
            // Optional fallback
          }
        }
      }

      if (convType === 'TEAM_CHANNEL') {
        const teamId = Number(payload.related_team);
        const team = teamsStore.getRawTeamById(teamId);
        if (!team || team.organization !== actor.organization) {
          throw new ApiError(400, 'Select a valid team in this organization.', {
            related_team: 'Team not found.',
          });
        }
        relatedTeam = team.id;
        const teamMemberIds = new Set();
        try {
          const tMembers = teamsStore.listMembers(team.id);
          for (const tm of tMembers.results || []) {
            teamMemberIds.add(tm.organization_membership);
          }
        } catch {
          // Empty team
        }
        if (memberIds.size === 0) {
          for (const id of teamMemberIds) memberIds.add(id);
        } else {
          for (const id of Array.from(memberIds)) {
            if (!teamMemberIds.has(id)) memberIds.delete(id);
          }
        }
      }

      const conv = {
        id: state.nextConversationId++,
        organization: actor.organization,
        conversation_type: convType,
        name,
        description,
        direct_key: null,
        created_by: actor.id,
        related_project: relatedProject,
        related_team: relatedTeam,
        is_active: true,
        created_at: now,
        updated_at: now,
      };
      state.conversations.push(conv);

      // Creator is always admin
      state.participants.push({
        id: state.nextParticipantId++,
        conversation: conv.id,
        organization_membership: actor.id,
        role: 'admin',
        joined_at: now,
        last_read_at: now,
        is_muted: false,
        is_active: true,
      });

      for (const mid of memberIds) {
        if (mid === actor.id) continue;
        const m = organizationsStore.getRawMembershipById(mid);
        if (!m || m.organization !== actor.organization) continue;
        state.participants.push({
          id: state.nextParticipantId++,
          conversation: conv.id,
          organization_membership: mid,
          role: 'member',
          joined_at: now,
          last_read_at: null,
          is_muted: false,
          is_active: true,
        });
      }

      state.messages.push({
        id: state.nextMessageId++,
        conversation: conv.id,
        sender: actor.id,
        message_type: 'SYSTEM',
        content: `${actor.full_name} created #${conv.name}.`,
        edited_at: null,
        deleted_at: null,
        created_at: now,
        updated_at: now,
      });

      save();
      return { conversation: enrichConversation(conv, actor), created: true };
    },

    updateConversation(convId, payload = {}, actorId = null) {
      const conv = getConversationOrThrow(convId);
      const actor = resolveActor(actorId, conv.organization);
      assertCanManage(conv, actor);

      if (payload.name !== undefined) {
        const nextName = String(payload.name || '').trim();
        if (!nextName) {
          throw new ApiError(400, 'Conversation name cannot be empty.');
        }
        conv.name = nextName;
      }
      if (payload.description !== undefined) {
        conv.description = String(payload.description || '').trim();
      }
      if (payload.is_active !== undefined) {
        conv.is_active = Boolean(payload.is_active);
      }
      conv.updated_at = new Date().toISOString();
      save();
      return enrichConversation(conv, actor);
    },

    deleteConversation(convId, actorId = null) {
      const conv = getConversationOrThrow(convId);
      const actor = resolveActor(actorId, conv.organization);
      assertCanManage(conv, actor);
      conv.is_active = false;
      conv.updated_at = new Date().toISOString();
      save();
    },

    listParticipants(convId, actorId = null) {
      const conv = getConversationOrThrow(convId);
      const actor = resolveActor(actorId, conv.organization);
      assertAccess(conv, actor);
      const results = state.participants
        .filter((p) => p.conversation === conv.id && p.is_active)
        .map(enrichParticipant);
      return { count: results.length, results };
    },

    addParticipant(convId, payload = {}, actorId = null) {
      const conv = getConversationOrThrow(convId);
      const actor = resolveActor(actorId, conv.organization);
      assertCanManage(conv, actor);
      const memberId = Number(payload.organization_membership);
      const member = organizationsStore.getRawMembershipById(memberId);
      if (!member || member.organization !== conv.organization) {
        throw new ApiError(400, 'Participant must belong to the same organization.');
      }
      const role = PARTICIPANT_ROLES.includes(payload.role) ? payload.role : 'member';
      const existing = state.participants.find(
        (p) => p.conversation === conv.id && p.organization_membership === member.id
      );
      if (existing) {
        existing.is_active = true;
        existing.role = role;
        save();
        return enrichParticipant(existing);
      }
      const created = {
        id: state.nextParticipantId++,
        conversation: conv.id,
        organization_membership: member.id,
        role,
        joined_at: new Date().toISOString(),
        last_read_at: null,
        is_muted: false,
        is_active: true,
      };
      state.participants.push(created);
      save();
      return enrichParticipant(created);
    },

    removeParticipant(convId, participantId, actorId = null) {
      const conv = getConversationOrThrow(convId);
      const actor = resolveActor(actorId, conv.organization);
      assertCanManage(conv, actor);
      const p = state.participants.find(
        (row) => row.id === Number(participantId) && row.conversation === conv.id && row.is_active
      );
      if (!p) {
        throw new ApiError(404, 'Participant not found.');
      }
      p.is_active = false;
      save();
      return p;
    },

    listMessages(convId, { limit = 30, before = null } = {}, actorId = null) {
      const conv = getConversationOrThrow(convId);
      const actor = resolveActor(actorId, conv.organization);
      assertAccess(conv, actor);

      const safeLimit = Math.min(Math.max(Number(limit) || 30, 1), 100);
      const beforeNum = before != null && String(before).trim() !== '' ? Number(before) : null;

      let rows = state.messages
        .filter((m) => m.conversation === conv.id)
        .filter((m) => (Number.isFinite(beforeNum) ? m.id < beforeNum : true))
        .sort((a, b) => b.id - a.id);

      const hasMore = rows.length > safeLimit;
      rows = rows.slice(0, safeLimit).reverse().map(enrichMessage);
      return { count: rows.length, has_more: hasMore, results: rows };
    },

    createMessage(convId, payload = {}, actorId = null) {
      const conv = getConversationOrThrow(convId);
      const actor = resolveActor(actorId, conv.organization);
      assertAccess(conv, actor);

      const content = String(payload.content ?? '').trim();
      const hasAttachment = Boolean(payload.has_attachment);
      if (!content && !hasAttachment) {
        throw new ApiError(400, 'Message cannot be empty unless it includes an attachment.', {
          content: 'Enter a message or attach a file.',
        });
      }
      const messageType = MESSAGE_TYPES.includes(payload.message_type)
        ? payload.message_type
        : 'TEXT';
      const now = new Date().toISOString();

      const parentId = payload.parent_message ? Number(payload.parent_message) : null;
      if (parentId) {
        const parent = state.messages.find(
          (m) => m.id === parentId && m.conversation === conv.id && !m.deleted_at
        );
        if (!parent) {
          throw new ApiError(404, 'Parent message not found in this conversation.');
        }
      }

      const mentions = Array.isArray(payload.mentions)
        ? Array.from(new Set(payload.mentions.map(Number).filter((n) => Number.isInteger(n) && n > 0)))
        : [];
      const linkedFileIds = Array.isArray(payload.linked_file_ids)
        ? Array.from(new Set(payload.linked_file_ids.map(Number).filter((n) => Number.isInteger(n) && n > 0)))
        : [];

      // Sender is strictly server-resolved from actor; never trust payload.sender
      const msg = {
        id: state.nextMessageId++,
        conversation: conv.id,
        sender: actor.id,
        message_type: messageType,
        content,
        topic: String(payload.topic || '').trim().slice(0, 120),
        parent_message: parentId,
        is_pinned: false,
        mentions,
        linked_file_ids: linkedFileIds,
        edited_at: null,
        deleted_at: null,
        created_at: now,
        updated_at: now,
      };
      state.messages.push(msg);
      conv.updated_at = now;

      // Sender has read their own message
      const part = getActiveParticipant(conv.id, actor.id);
      if (part) {
        part.last_read_at = now;
      }

      save();
      return enrichMessage(msg);
    },

    updateMessage(messageId, payload = {}, actorId = null) {
      const msg = state.messages.find((m) => m.id === Number(messageId));
      if (!msg) throw new ApiError(404, 'Message not found.');
      const conv = getConversationOrThrow(msg.conversation);
      const actor = resolveActor(actorId, conv.organization);
      assertAccess(conv, actor);

      if (msg.deleted_at) {
        throw new ApiError(403, 'Deleted messages cannot be edited.');
      }
      if (msg.sender !== actor.id) {
        throw new ApiError(403, 'You can only edit your own messages.');
      }
      const content = String(payload.content ?? '').trim();
      if (!content) {
        throw new ApiError(400, 'Edited message content cannot be empty.');
      }
      const now = new Date().toISOString();
      msg.content = content;
      msg.edited_at = now;
      msg.updated_at = now;
      save();
      return enrichMessage(msg);
    },

    deleteMessage(messageId, actorId = null) {
      const msg = state.messages.find((m) => m.id === Number(messageId));
      if (!msg) throw new ApiError(404, 'Message not found.');
      const conv = getConversationOrThrow(msg.conversation);
      const actor = resolveActor(actorId, conv.organization);
      const part = assertAccess(conv, actor);

      const isOwner = msg.sender === actor.id;
      const isAdmin = part.role === 'admin' || actor.role === 'organization_admin';
      if (!isOwner && !isAdmin) {
        throw new ApiError(403, 'You can only delete your own messages.');
      }
      const now = new Date().toISOString();
      msg.deleted_at = now;
      msg.content = '';
      msg.updated_at = now;
      save();
      return enrichMessage(msg);
    },

    togglePinMessage(messageId, actorId = null) {
      const msg = state.messages.find((m) => m.id === Number(messageId));
      if (!msg) throw new ApiError(404, 'Message not found.');
      const conv = getConversationOrThrow(msg.conversation);
      const actor = resolveActor(actorId, conv.organization);
      assertAccess(conv, actor);
      if (msg.deleted_at) {
        throw new ApiError(400, 'Deleted messages cannot be pinned.');
      }
      msg.is_pinned = !msg.is_pinned;
      msg.updated_at = new Date().toISOString();
      save();
      return enrichMessage(msg);
    },

    listThreads(convId, { topic = '', q = '', pinned = '' } = {}, actorId = null) {
      const conv = getConversationOrThrow(convId);
      const actor = resolveActor(actorId, conv.organization);
      assertAccess(conv, actor);
      const needle = String(q || '').trim().toLowerCase();
      const topicNeedle = String(topic || '').trim().toLowerCase();
      const all = state.messages.filter((m) => m.conversation === conv.id && !m.deleted_at);
      const top = all
        .filter((m) => !m.parent_message)
        .filter((m) => (pinned === 'true' ? Boolean(m.is_pinned) : true))
        .filter((m) => (!topicNeedle ? true : String(m.topic || '').toLowerCase() === topicNeedle))
        .filter((m) =>
          !needle
            ? true
            : m.content.toLowerCase().includes(needle) ||
              String(m.topic || '').toLowerCase().includes(needle)
        )
        .sort((a, b) => Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned)) || b.id - a.id)
        .map((m) => ({
          ...enrichMessage(m),
          replies: all
            .filter((r) => r.parent_message === m.id)
            .sort((a, b) => a.id - b.id)
            .map(enrichMessage),
        }));
      const pinnedMessages = all.filter((m) => m.is_pinned).map(enrichMessage);
      const topics = Array.from(
        new Set(all.map((m) => String(m.topic || '').trim()).filter(Boolean))
      ).sort();
      return {
        conversation: enrichConversation(conv, actor),
        topics,
        pinned: pinnedMessages,
        results: top,
      };
    },

    markMessageRead(messageId, actorId = null) {
      const msg = state.messages.find((m) => m.id === Number(messageId));
      if (!msg) throw new ApiError(404, 'Message not found.');
      const conv = getConversationOrThrow(msg.conversation);
      const actor = resolveActor(actorId, conv.organization);
      const part = assertAccess(conv, actor);

      let receipt = state.receipts.find(
        (r) => r.message === msg.id && r.organization_membership === actor.id
      );
      const now = new Date().toISOString();
      if (!receipt) {
        receipt = {
          id: state.nextReceiptId++,
          message: msg.id,
          organization_membership: actor.id,
          read_at: now,
        };
        state.receipts.push(receipt);
      }
      if (!part.last_read_at || msg.created_at > part.last_read_at) {
        part.last_read_at = msg.created_at;
      }
      save();
      return { conversation_id: conv.id, receipt: enrichReceipt(receipt) };
    },

    getReadStatus(convId, actorId = null) {
      const conv = getConversationOrThrow(convId);
      const actor = resolveActor(actorId, conv.organization);
      assertAccess(conv, actor);
      const msgIds = new Set(state.messages.filter((m) => m.conversation === conv.id).map((m) => m.id));
      return {
        conversation: conv.id,
        participants: state.participants
          .filter((p) => p.conversation === conv.id && p.is_active)
          .map((p) => ({
            organization_membership: p.organization_membership,
            last_read_at: p.last_read_at,
          })),
        receipts: state.receipts.filter((r) => msgIds.has(r.message)).map(enrichReceipt),
      };
    },

    addAttachment(messageId, payload = {}, actorId = null) {
      const msg = state.messages.find((m) => m.id === Number(messageId));
      if (!msg) throw new ApiError(404, 'Message not found.');
      const conv = getConversationOrThrow(msg.conversation);
      const actor = resolveActor(actorId, conv.organization);
      assertAccess(conv, actor);
      if (msg.sender !== actor.id) {
        throw new ApiError(403, 'Only the message sender can attach files.');
      }

      const rawName = path.basename(String(payload.filename || '').trim());
      if (!rawName) {
        throw new ApiError(400, 'Attachment filename is required.');
      }
      const ext = path.extname(rawName).toLowerCase();
      if (!ALLOWED_CHAT_EXTENSIONS.has(ext)) {
        throw new ApiError(400, `File extension '${ext}' is not allowed.`);
      }
      const base64Raw = String(payload.content_base64 || '');
      const cleaned = base64Raw.includes(',') ? base64Raw.split(',')[1] : base64Raw;
      const buffer = Buffer.from(cleaned, 'base64');
      if (buffer.length === 0) {
        throw new ApiError(400, 'Uploaded file is empty.');
      }
      if (buffer.length > MAX_CHAT_ATTACHMENT_BYTES) {
        throw new ApiError(400, 'Attachment exceeds the 5 MB upload limit.');
      }

      const detectedMime = detectMimeFromBuffer(buffer, rawName);
      if (IMAGE_EXTENSIONS.has(ext) && !detectedMime.startsWith('image/')) {
        throw new ApiError(400, 'File contents do not match the declared image extension.');
      }

      const relDir = path.join(`org_${conv.organization}`, `conv_${conv.id}`);
      const storedFilename = `${crypto.randomUUID()}${ext}`;
      const relPath = path.join(relDir, storedFilename);
      const resolvedUploads = path.resolve(uploadsDir);
      const absPath = path.resolve(resolvedUploads, relPath);
      if (!absPath.startsWith(resolvedUploads + path.sep)) {
        throw new ApiError(400, 'Invalid attachment storage path.');
      }

      if (persist) {
        fs.mkdirSync(path.dirname(absPath), { recursive: true });
        fs.writeFileSync(absPath, buffer);
      }

      const att = {
        id: state.nextAttachmentId++,
        message: msg.id,
        stored_path: relPath,
        original_filename: rawName,
        file_size: buffer.length,
        mime_type: detectedMime,
        uploaded_by: actor.id,
        uploaded_at: new Date().toISOString(),
      };
      state.attachments.push(att);

      if (msg.message_type === 'TEXT') {
        msg.message_type = detectedMime.startsWith('image/') ? 'IMAGE' : 'FILE';
      }
      save();
      return {
        attachment: enrichAttachment(att),
        message: enrichMessage(msg),
        conversation_id: conv.id,
      };
    },

    getAttachmentForDownload(attachmentId, actorId = null) {
      const att = state.attachments.find((a) => a.id === Number(attachmentId));
      if (!att) throw new ApiError(404, 'Attachment not found.');
      const msg = state.messages.find((m) => m.id === att.message);
      if (!msg) throw new ApiError(404, 'Parent message not found.');
      const conv = getConversationOrThrow(msg.conversation);
      const actor = resolveActor(actorId, conv.organization);
      assertAccess(conv, actor);

      const resolvedUploads = path.resolve(uploadsDir);
      const absPath = path.resolve(resolvedUploads, att.stored_path);
      if (!absPath.startsWith(resolvedUploads + path.sep) || !fs.existsSync(absPath)) {
        throw new ApiError(404, 'Attachment file is unavailable on disk.');
      }
      return { row: enrichAttachment(att), absPath };
    },

    deleteAttachment(attachmentId, actorId = null) {
      const att = state.attachments.find((a) => a.id === Number(attachmentId));
      if (!att) throw new ApiError(404, 'Attachment not found.');
      const msg = state.messages.find((m) => m.id === att.message);
      if (!msg) throw new ApiError(404, 'Parent message not found.');
      const conv = getConversationOrThrow(msg.conversation);
      const actor = resolveActor(actorId, conv.organization);
      const part = assertAccess(conv, actor);
      if (msg.sender !== actor.id && part.role !== 'admin' && actor.role !== 'organization_admin') {
        throw new ApiError(403, 'You are not authorized to delete this attachment.');
      }
      const resolvedUploads = path.resolve(uploadsDir);
      const absPath = path.resolve(resolvedUploads, att.stored_path);
      if (absPath.startsWith(resolvedUploads + path.sep) && fs.existsSync(absPath)) {
        fs.unlinkSync(absPath);
      }
      state.attachments = state.attachments.filter((a) => a.id !== att.id);
      save();
      return { conversation_id: conv.id, message: enrichMessage(msg) };
    },

    search({ q = '', organization = null } = {}, actorId = null) {
      const actor = resolveActor(actorId, organization);
      const needle = String(q || '').trim().toLowerCase();
      if (!needle) {
        return { query: '', conversations: [], messages: [] };
      }
      const accessible = state.conversations.filter((c) => {
        if (!c.is_active || c.organization !== actor.organization) return false;
        try {
          assertAccess(c, actor);
          return true;
        } catch {
          return false;
        }
      });
      const accessibleIds = new Set(accessible.map((c) => c.id));

      const matchedConversations = accessible
        .filter((c) => {
          if (c.name.toLowerCase().includes(needle) || c.description.toLowerCase().includes(needle)) {
            return true;
          }
          const parts = state.participants.filter((p) => p.conversation === c.id && p.is_active);
          return parts.some((p) => {
            const m = organizationsStore.getRawMembershipById(p.organization_membership);
            return (
              m &&
              (m.full_name.toLowerCase().includes(needle) ||
                m.employee_id.toLowerCase().includes(needle))
            );
          });
        })
        .slice(0, 20)
        .map((c) => enrichConversation(c, actor));

      const matchedMessages = state.messages
        .filter(
          (m) =>
            accessibleIds.has(m.conversation) &&
            !m.deleted_at &&
            m.content.toLowerCase().includes(needle)
        )
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, 30)
        .map(enrichMessage);

      return {
        query: q,
        conversations: matchedConversations,
        messages: matchedMessages,
      };
    },

    searchAccessibleMessagesAndAttachments({ organization = null } = {}, actorId = null) {
      const actor = resolveActor(actorId, organization);
      const accessible = state.conversations.filter((c) => {
        if (c.organization !== actor.organization || !c.is_active) return false;
        return Boolean(getActiveParticipant(c.id, actor.id));
      });
      const convMap = new Map(accessible.map((c) => [c.id, c]));
      const messages = state.messages
        .filter((m) => convMap.has(m.conversation) && !m.deleted_at)
        .map((m) => {
          const conv = convMap.get(m.conversation);
          const attCount = state.attachments.filter((a) => a.message === m.id).length;
          return {
            ...enrichMessage(m),
            conversation_name: conv?.name || 'Direct Conversation',
            conversation_type: conv?.conversation_type || 'DIRECT',
            attachment_count: attCount,
          };
        });

      const msgMap = new Map(state.messages.map((m) => [m.id, m]));
      const attachments = state.attachments
        .filter((a) => {
          const m = msgMap.get(a.message);
          return m && !m.deleted_at && convMap.has(m.conversation);
        })
        .map((a) => {
          const m = msgMap.get(a.message);
          const conv = convMap.get(m.conversation);
          const uploader = a.uploaded_by ? organizationsStore.getRawMembershipById(a.uploaded_by) : null;
          return {
            id: a.id,
            source: 'chat',
            original_filename: a.original_filename,
            mime_type: a.mime_type || 'application/octet-stream',
            file_size: a.file_size || 0,
            uploaded_by: a.uploaded_by,
            uploaded_by_name: uploader?.full_name || 'Member',
            uploaded_at: a.uploaded_at,
            conversation_id: m.conversation,
            conversation_name: conv?.name || 'Direct Conversation',
            download_url: `/api/chat/attachments/${a.id}/`,
          };
        });

      return { messages, attachments, conversations: accessible.map((c) => enrichConversation(c, actor)) };
    },
  };
}
