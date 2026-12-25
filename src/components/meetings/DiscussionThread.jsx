import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquareReply, Paperclip, Pin, Send } from 'lucide-react';
import PinnedMessage from './PinnedMessage.jsx';

export default function DiscussionThread({
  messages = [],
  onSendMessage,
  onTogglePin,
  sending = false,
  placeholder = 'Start a structured discussion thread...',
}) {
  const [content, setContent] = useState('');
  const [topic, setTopic] = useState('');
  const [replyTo, setReplyTo] = useState(null);

  const pinned = messages.filter((m) => m.is_pinned);
  const roots = messages.filter((m) => !m.parent_message);
  const repliesByParent = new Map();
  for (const m of messages) {
    if (m.parent_message) {
      const list = repliesByParent.get(m.parent_message) || [];
      list.push(m);
      repliesByParent.set(m.parent_message, list);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed) return;
    await onSendMessage?.({
      content: trimmed,
      topic: topic.trim() || undefined,
      parent_message: replyTo?.id || null,
    });
    setContent('');
    setReplyTo(null);
  }

  return (
    <div className="space-y-4">
      {pinned.length > 0 && (
        <div className="space-y-2">
          {pinned.map((msg) => (
            <PinnedMessage
              key={`pin-${msg.id}`}
              message={msg}
              onUnpin={onTogglePin}
            />
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        {replyTo && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-1.5 text-[11px] text-blue-700">
            <span className="truncate">
              Replying to <strong>{replyTo.sender_name || 'message'}</strong>: {replyTo.content}
            </span>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              className="font-semibold hover:underline cursor-pointer shrink-0"
            >
              Cancel
            </button>
          </div>
        )}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[200px_minmax(0,1fr)]">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Topic tag (optional)"
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
          />
          <input
            type="text"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={placeholder}
            className="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
          />
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={sending || !content.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            {sending ? 'Posting...' : replyTo ? 'Post Reply' : 'Post Message'}
          </button>
        </div>
      </form>

      {!roots.length ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center text-xs text-slate-500">
          No messages in this channel yet. Start the conversation above.
        </div>
      ) : (
        <ul className="space-y-3">
          {roots.map((msg) => {
            const replies = repliesByParent.get(msg.id) || [];
            return (
              <li key={msg.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <strong className="font-semibold text-slate-900">
                      {msg.sender_name || msg.sender?.full_name || 'Member'}
                    </strong>
                    {msg.topic && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                        #{msg.topic}
                      </span>
                    )}
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {String(msg.created_at || '').slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onTogglePin?.(msg.id)}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                        msg.is_pinned
                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <Pin className="h-3 w-3" aria-hidden="true" />
                      {msg.is_pinned ? 'Unpin' : 'Pin'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setReplyTo(msg)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                    >
                      <MessageSquareReply className="h-3 w-3" aria-hidden="true" />
                      Reply
                    </button>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-slate-800 whitespace-pre-line break-words">
                  {msg.content}
                </p>

                {Array.isArray(msg.linked_file_ids) && msg.linked_file_ids.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                    <Paperclip className="h-3 w-3 text-slate-400" aria-hidden="true" />
                    {msg.linked_file_ids.map((fid) => (
                      <Link
                        key={fid}
                        to={`/files/${fid}`}
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-blue-600 hover:underline"
                      >
                        File #{fid}
                      </Link>
                    ))}
                  </div>
                )}

                {replies.length > 0 && (
                  <ul className="mt-2 space-y-2 border-l-2 border-slate-200 pl-3.5">
                    {replies.map((reply) => (
                      <li key={reply.id} className="rounded-lg bg-slate-50 px-3 py-2 text-xs">
                        <div className="flex items-center gap-2">
                          <strong className="font-semibold text-slate-900">
                            {reply.sender_name || reply.sender?.full_name || 'Member'}
                          </strong>
                          <span className="text-[10px] text-slate-400 tabular-nums">
                            {String(reply.created_at || '').slice(0, 16).replace('T', ' ')}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-700 whitespace-pre-line break-words">
                          {reply.content}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
