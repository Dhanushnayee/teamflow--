import { useEffect, useState } from 'react';
import { Hash, MessageSquare, Search, X } from 'lucide-react';
import { searchChat } from '../../services/chatService.js';
import {
  formatConversationTimestamp,
  getConversationDisplayMeta,
} from '../../utils/chatHelpers.js';

export default function ChatSearch({
  value,
  onChange,
  organizationId,
  actorId,
  onSelectConversation,
}) {
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const trimmed = String(value || '').trim();
    if (trimmed.length < 2) {
      setResults(null);
      setLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const data = await searchChat(trimmed, organizationId, actorId, controller.signal);
        setResults(data);
      } catch {
        if (!controller.signal.aborted) {
          setResults({ conversations: [], messages: [] });
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [value, organizationId, actorId]);

  return (
    <div className="relative">
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
        aria-hidden="true"
      />
      <label htmlFor="chat-inbox-search" className="sr-only">
        Search conversations and messages
      </label>
      <input
        id="chat-inbox-search"
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search messages or channels..."
        className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
      />
      {value ? (
        <button
          type="button"
          onClick={() => {
            onChange('');
            setResults(null);
          }}
          aria-label="Clear chat search"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}

      {results && String(value || '').trim().length >= 2 ? (
        <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
          {loading ? (
            <p className="px-2 py-3 text-center text-xs text-slate-500">Searching...</p>
          ) : results.conversations.length === 0 && results.messages.length === 0 ? (
            <p className="px-2 py-3 text-center text-xs text-slate-500">
              No authorized matches found.
            </p>
          ) : (
            <div className="space-y-2">
              {results.conversations.length > 0 ? (
                <div>
                  <p className="px-2 pb-1 text-[11px] font-semibold text-slate-400">
                    Conversations
                  </p>
                  {results.conversations.map((conv) => {
                    const meta = getConversationDisplayMeta(conv, actorId);
                    return (
                      <button
                        key={`sc-${conv.id}`}
                        type="button"
                        onClick={() => {
                          onSelectConversation(conv.id);
                          onChange('');
                          setResults(null);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-slate-50 cursor-pointer"
                      >
                        {meta.isDirect ? (
                          <MessageSquare className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        ) : (
                          <Hash className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        )}
                        <span className="truncate text-xs font-medium text-slate-800">
                          {meta.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {results.messages.length > 0 ? (
                <div>
                  <p className="px-2 pb-1 text-[11px] font-semibold text-slate-400">
                    Messages
                  </p>
                  {results.messages.map((msg) => (
                    <button
                      key={`sm-${msg.id}`}
                      type="button"
                      onClick={() => {
                        onSelectConversation(msg.conversation);
                        onChange('');
                        setResults(null);
                      }}
                      className="flex w-full flex-col rounded-lg px-2 py-1.5 text-left hover:bg-slate-50 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[11px] font-medium text-slate-700">
                          {msg.sender_detail?.full_name || 'Member'}
                        </span>
                        <span className="shrink-0 text-[10px] tabular-nums text-slate-400">
                          {formatConversationTimestamp(msg.created_at)}
                        </span>
                      </div>
                      <p className="truncate text-xs text-slate-500">{msg.content}</p>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
