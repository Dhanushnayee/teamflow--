import { FolderKanban, Hash, Users } from 'lucide-react';
import OnlineStatus from './OnlineStatus.jsx';
import {
  formatAvatarTone,
  formatConversationTimestamp,
  getConversationDisplayMeta,
  getInitials,
} from '../../utils/chatHelpers.js';

export default function ConversationItem({
  conversation,
  currentActorId,
  isSelected = false,
  onlineMemberIds = [],
  onSelect,
}) {
  const meta = getConversationDisplayMeta(conversation, currentActorId);
  const lastMsg = conversation.last_message;
  const unread = Number(conversation.unread_count || 0);
  const peerOnline = meta.peer
    ? onlineMemberIds.includes(Number(meta.peer.id))
    : false;

  const previewText = lastMsg
    ? lastMsg.is_deleted
      ? 'Message deleted'
      : lastMsg.content || (lastMsg.attachments?.length ? 'Shared an attachment' : '')
    : meta.subtitle;

  const renderIcon = () => {
    if (meta.isDirect) {
      return (
        <div className="relative shrink-0">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold ${formatAvatarTone(
              meta.peer?.id || conversation.id
            )}`}
          >
            {getInitials(meta.title)}
          </div>
          <span className="absolute -bottom-0.5 -right-0.5">
            <OnlineStatus online={peerOnline} size="sm" />
          </span>
        </div>
      );
    }

    if (conversation.conversation_type === 'PROJECT_CHANNEL') {
      return (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
          <FolderKanban className="h-4 w-4" aria-hidden="true" />
        </div>
      );
    }

    if (conversation.conversation_type === 'GROUP') {
      return (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
          <Users className="h-4 w-4" aria-hidden="true" />
        </div>
      );
    }

    return (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
        <Hash className="h-4 w-4" aria-hidden="true" />
      </div>
    );
  };

  return (
    <button
      type="button"
      onClick={() => onSelect(conversation.id)}
      className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer ${
        isSelected
          ? 'bg-blue-50 text-slate-900'
          : 'text-slate-700 hover:bg-slate-50'
      }`}
    >
      {renderIcon()}

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`truncate text-sm ${
              isSelected || unread > 0 ? 'font-semibold text-slate-900' : 'font-medium text-slate-800'
            }`}
          >
            {meta.isDirect ? meta.title : `# ${meta.title}`}
          </span>
          {lastMsg?.created_at ? (
            <span className="shrink-0 text-[11px] tabular-nums text-slate-400">
              {formatConversationTimestamp(lastMsg.created_at)}
            </span>
          ) : null}
        </div>

        <div className="mt-0.5 flex items-center justify-between gap-2">
          <p className="truncate text-xs text-slate-500">{previewText}</p>
          {unread > 0 ? (
            <span className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-semibold tabular-nums text-white">
              {unread > 99 ? '99+' : unread}
            </span>
          ) : null}
        </div>
      </div>
    </button>
  );
}
