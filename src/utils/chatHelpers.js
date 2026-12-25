/**
 * Pure formatting and helper utilities for TeamFlow Phase 8 Chat.
 */

export const ALLOWED_EXTENSIONS = [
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
];

export const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;

export function getInitials(name = '') {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'TF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function formatMessageTime(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatConversationTimestamp(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) {
    return formatMessageTime(isoString);
  }
  const diffDays = Math.floor((now.getTime() - date.getTime()) / 86400000);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) {
    return date.toLocaleDateString([], { weekday: 'short' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function formatFileSize(bytes) {
  const num = Number(bytes || 0);
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

export function getConversationDisplayMeta(conversation, currentActorId) {
  if (!conversation) {
    return { title: 'Conversation', subtitle: '', isDirect: false, peer: null };
  }
  if (conversation.conversation_type === 'DIRECT') {
    const peerPart =
      (conversation.participants || []).find(
        (p) => Number(p.organization_membership) !== Number(currentActorId)
      ) || (conversation.participants || [])[0];
    const peer = peerPart?.member || null;
    return {
      title: peer?.full_name || 'Direct Message',
      subtitle: peer?.job_title || peer?.department || 'Direct message',
      isDirect: true,
      peer,
    };
  }
  if (conversation.conversation_type === 'PROJECT_CHANNEL') {
    const projKey = conversation.related_project_detail?.project_key;
    return {
      title: conversation.name || 'project-channel',
      subtitle: projKey
        ? `${projKey} · ${conversation.related_project_detail.name}`
        : conversation.description || 'Project channel',
      isDirect: false,
      peer: null,
    };
  }
  if (conversation.conversation_type === 'TEAM_CHANNEL') {
    return {
      title: conversation.name || 'team-channel',
      subtitle: conversation.related_team_detail?.name || conversation.description || 'Team channel',
      isDirect: false,
      peer: null,
    };
  }
  return {
    title: conversation.name || 'Group Conversation',
    subtitle:
      conversation.description ||
      `${(conversation.participants || []).length} members`,
    isDirect: false,
    peer: null,
  };
}

export function mergeMessageUnique(list, incoming) {
  if (!incoming || incoming.id == null) return list;
  const idx = list.findIndex((m) => Number(m.id) === Number(incoming.id));
  if (idx >= 0) {
    const next = [...list];
    next[idx] = { ...next[idx], ...incoming };
    return next;
  }
  return [...list, incoming].sort((a, b) => {
    const tA = new Date(a.created_at || 0).getTime();
    const tB = new Date(b.created_at || 0).getTime();
    return tA - tB || Number(a.id) - Number(b.id);
  });
}

export function prependMessagesUnique(existing, older) {
  const seen = new Set(existing.map((m) => Number(m.id)));
  const uniqueOlder = (older || []).filter((m) => !seen.has(Number(m.id)));
  return [...uniqueOlder, ...existing].sort((a, b) => {
    const tA = new Date(a.created_at || 0).getTime();
    const tB = new Date(b.created_at || 0).getTime();
    return tA - tB || Number(a.id) - Number(b.id);
  });
}

export function groupConversationsByType(conversations = []) {
  return {
    direct: conversations.filter((c) => c.conversation_type === 'DIRECT'),
    groups: conversations.filter((c) => c.conversation_type === 'GROUP'),
    projects: conversations.filter((c) => c.conversation_type === 'PROJECT_CHANNEL'),
    teams: conversations.filter((c) => c.conversation_type === 'TEAM_CHANNEL'),
  };
}

export function buildWsUrl(pathWithQuery) {
  const configured = import.meta?.env?.VITE_WS_BASE_URL;
  if (configured) {
    return `${String(configured).replace(/\/+$/, '')}${pathWithQuery}`;
  }
  if (typeof window === 'undefined') return `ws://localhost:3000${pathWithQuery}`;
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}${pathWithQuery}`;
}

export function validateAttachmentClient(file) {
  if (!file) return 'No file selected.';
  const name = String(file.name || '').trim();
  const dot = name.lastIndexOf('.');
  const ext = dot >= 0 ? name.slice(dot).toLowerCase() : '';
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    return `File type '${ext || 'unknown'}' is not supported.`;
  }
  if (file.size <= 0) {
    return 'Selected file is empty.';
  }
  if (file.size > MAX_ATTACHMENT_BYTES) {
    return 'File exceeds the 5 MB limit.';
  }
  return null;
}

export function formatAvatarTone(seed = 0) {
  const tones = [
    'bg-blue-600 text-white',
    'bg-indigo-600 text-white',
    'bg-violet-600 text-white',
    'bg-slate-700 text-white',
    'bg-cyan-700 text-white',
    'bg-emerald-700 text-white',
  ];
  const n = Math.abs(Number(seed) || 0);
  return tones[n % tones.length];
}
