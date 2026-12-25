import { useEffect, useRef } from 'react';
import {
  ArrowLeft,
  FolderKanban,
  Hash,
  Info,
  MessageSquare,
  Users,
} from 'lucide-react';
import MessageBubble from './MessageBubble.jsx';
import MessageComposer from './MessageComposer.jsx';
import OnlineStatus from './OnlineStatus.jsx';
import TypingIndicator from './TypingIndicator.jsx';
import {
  formatAvatarTone,
  getConversationDisplayMeta,
  getInitials,
} from '../../utils/chatHelpers.js';

export default function ChatWindow({
  conversation,
  messages = [],
  currentActorId,
  canManage = false,
  onlineMemberIds = [],
  typingUsers = [],
  socketStatus = 'disconnected',
  hasMore = false,
  loadingMessages = false,
  loadingOlder = false,
  sending = false,
  uploadProgress = null,
  composerError = '',
  detailsOpen = false,
  onToggleDetails,
  onBackMobile,
  onLoadOlder,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
  onRetryMessage,
  onTypingChange,
}) {
  const scrollContainerRef = useRef(null);
  const prevLengthRef = useRef(0);
  const prevScrollHeightRef = useRef(0);
  const loadingOlderFlagRef = useRef(false);
  const isNearBottomRef = useRef(true);

  // Auto-scroll to latest message only on conversation switch, own send, or when already near the bottom
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    if (loadingOlderFlagRef.current) {
      const diff = container.scrollHeight - prevScrollHeightRef.current;
      container.scrollTop = diff > 0 ? diff : 0;
      loadingOlderFlagRef.current = false;
    } else if (prevLengthRef.current === 0 && messages.length > 0) {
      container.scrollTop = container.scrollHeight;
      isNearBottomRef.current = true;
    } else if (messages.length > prevLengthRef.current) {
      const newest = messages[messages.length - 1];
      const isOwnNew = newest && Number(newest.sender) === Number(currentActorId);
      if (isNearBottomRef.current || isOwnNew) {
        container.scrollTop = container.scrollHeight;
        isNearBottomRef.current = true;
      }
    }
    prevLengthRef.current = messages.length;
  }, [messages.length, conversation?.id, currentActorId]);

  useEffect(() => {
    prevLengthRef.current = 0;
    isNearBottomRef.current = true;
  }, [conversation?.id]);

  const handleScroll = () => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    isNearBottomRef.current = distanceFromBottom < 120;

    if (!hasMore || loadingOlder || loadingMessages) return;
    if (container.scrollTop <= 48) {
      prevScrollHeightRef.current = container.scrollHeight;
      loadingOlderFlagRef.current = true;
      onLoadOlder?.();
    }
  };

  if (!conversation) {
    return (
      <div className="flex h-full flex-1 flex-col items-center justify-center bg-slate-50 px-6 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white border border-slate-200 text-slate-400">
          <MessageSquare className="h-6 w-6" aria-hidden="true" />
        </div>
        <h3 className="mt-4 font-display text-base font-semibold text-slate-900">
          Select a conversation
        </h3>
        <p className="mt-1 max-w-xs text-xs text-slate-500">
          Choose a direct message, group, or channel from the list to view message history and collaborate in real time.
        </p>
      </div>
    );
  }

  const meta = getConversationDisplayMeta(conversation, currentActorId);
  const peerOnline = meta.peer
    ? onlineMemberIds.includes(Number(meta.peer.id))
    : false;
  const participantCount = (conversation.participants || []).length;

  return (
    <section className="flex h-full min-w-0 flex-1 flex-col bg-slate-50">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBackMobile}
            aria-label="Back to conversations"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 md:hidden cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          {meta.isDirect ? (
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
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              {conversation.conversation_type === 'PROJECT_CHANNEL' ? (
                <FolderKanban className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              ) : conversation.conversation_type === 'GROUP' ? (
                <Users className="h-4 w-4 text-blue-600" aria-hidden="true" />
              ) : (
                <Hash className="h-4 w-4 text-slate-600" aria-hidden="true" />
              )}
            </div>
          )}

          <div className="min-w-0">
            <h2 className="truncate font-display text-sm font-semibold text-slate-900">
              {meta.isDirect ? meta.title : `# ${meta.title}`}
            </h2>
            <p className="truncate text-xs text-slate-500">
              {meta.isDirect ? (peerOnline ? 'Online' : 'Offline') : meta.subtitle}
              {!meta.isDirect ? ` · ${participantCount} members` : ''}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {socketStatus === 'reconnecting' ? (
            <span className="text-xs font-medium text-amber-600">Reconnecting...</span>
          ) : null}

          <button
            type="button"
            onClick={onToggleDetails}
            aria-label={detailsOpen ? 'Hide conversation details' : 'Show conversation details'}
            aria-pressed={detailsOpen}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors cursor-pointer ${
              detailsOpen
                ? 'bg-blue-50 text-blue-600'
                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Info className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="main-scroll flex-1 overflow-y-auto py-4"
      >
        {hasMore ? (
          <div className="mb-3 flex justify-center">
            <button
              type="button"
              disabled={loadingOlder}
              onClick={() => {
                if (scrollContainerRef.current) {
                  prevScrollHeightRef.current = scrollContainerRef.current.scrollHeight;
                  loadingOlderFlagRef.current = true;
                }
                onLoadOlder?.();
              }}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              {loadingOlder ? 'Loading earlier messages...' : 'Load earlier messages'}
            </button>
          </div>
        ) : null}

        {loadingMessages ? (
          <div className="space-y-4 px-5">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="flex items-start gap-3 animate-pulse">
                <div className="h-8 w-8 rounded-full bg-slate-200" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3 w-32 rounded bg-slate-200" />
                  <div className="h-10 w-2/3 rounded-xl bg-white border border-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <p className="text-sm font-medium text-slate-700">No messages yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Send the first message below to start the discussion.
            </p>
          </div>
        ) : (
          <div>
            {messages.map((msg, idx) => {
              const prev = idx > 0 ? messages[idx - 1] : null;
              const showHeader =
                !prev ||
                prev.message_type === 'SYSTEM' ||
                Number(prev.sender) !== Number(msg.sender) ||
                new Date(msg.created_at).getTime() - new Date(prev.created_at).getTime() >
                  5 * 60 * 1000;
              return (
                <MessageBubble
                  key={msg.clientKey || msg.id}
                  message={msg}
                  isOwn={Number(msg.sender) === Number(currentActorId)}
                  canDelete={canManage}
                  showHeader={showHeader}
                  onEdit={onEditMessage}
                  onDelete={onDeleteMessage}
                  onRetry={onRetryMessage}
                />
              );
            })}
          </div>
        )}

      </div>

      <div className="shrink-0 bg-slate-50 px-5 pb-1">
        <TypingIndicator users={typingUsers} />
      </div>

      <MessageComposer
        disabled={!conversation}
        sending={sending}
        uploadProgress={uploadProgress}
        error={composerError}
        onSend={onSendMessage}
        onTypingChange={onTypingChange}
      />
    </section>
  );
}
