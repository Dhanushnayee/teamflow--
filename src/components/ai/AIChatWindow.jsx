import { Trash2 } from 'lucide-react';
import AIMessageBubble from './AIMessageBubble.jsx';
import AIInputComposer from './AIInputComposer.jsx';
import AIResponseLoader from './AIResponseLoader.jsx';
import SuggestedPrompts from './SuggestedPrompts.jsx';

export default function AIChatWindow({
  conversation,
  messages = [],
  streamingText = '',
  loading = false,
  error = '',
  streaming = true,
  onToggleStreaming,
  onSend,
  onClear,
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold text-slate-900">
            {conversation?.title || 'New AI Conversation'}
          </h2>
          <p className="text-[11px] text-slate-400">
            Grounded strictly in your authorized TeamFlow workspace data.
          </p>
        </div>
        {conversation && messages.length > 0 && onClear && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
            Clear Messages
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      <div className="space-y-4">
        {messages.length === 0 && !loading && !streamingText ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 space-y-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">Ask TeamFlow anything</p>
              <p className="text-xs text-slate-500">
                Choose a suggested prompt below or describe what you need in natural language.
              </p>
            </div>
            <SuggestedPrompts onSelect={onSend} />
          </div>
        ) : (
          messages.map((msg) => <AIMessageBubble key={msg.id} message={msg} />)
        )}

        {streamingText && (
          <AIMessageBubble
            message={{
              id: 'streaming',
              role: 'assistant',
              content: streamingText,
              metadata: { model: 'Streaming...' },
            }}
          />
        )}

        {loading && !streamingText && <AIResponseLoader />}
      </div>

      <AIInputComposer
        onSend={onSend}
        disabled={loading}
        streaming={streaming}
        onToggleStreaming={onToggleStreaming}
      />
    </div>
  );
}
