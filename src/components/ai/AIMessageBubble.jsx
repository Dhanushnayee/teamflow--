import { useState } from 'react';
import { Check, Copy, Sparkles, User } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function AIMessageBubble({ message }) {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === 'user';
  const refs = Array.isArray(message.metadata?.references) ? message.metadata.references : [];

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(message.content || '');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <div className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}>
      {!isUser && (
        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
        </div>
      )}

      <div
        className={`max-w-[82%] rounded-2xl border px-4 py-3 text-xs leading-relaxed ${
          isUser
            ? 'border-slate-800 bg-slate-900 text-white'
            : 'border-slate-200 bg-white text-slate-800'
        }`}
      >
        <p className="whitespace-pre-wrap break-words">{message.content}</p>

        {!isUser && refs.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Sources:
            </span>
            {refs.slice(0, 6).map((ref, idx) =>
              ref.url ? (
                <Link
                  key={`${ref.category}-${ref.id}-${idx}`}
                  to={ref.url}
                  className="rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 hover:underline"
                >
                  {ref.title}
                </Link>
              ) : (
                <span
                  key={`${ref.category}-${ref.id}-${idx}`}
                  className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] text-slate-600"
                >
                  {ref.title}
                </span>
              )
            )}
          </div>
        )}

        {!isUser && (
          <div className="mt-2 flex items-center justify-between gap-3 text-[10px] text-slate-400">
            <span className="tabular-nums">
              {message.metadata?.model || 'Gemini'}
              {message.metadata?.tokens ? ` · ${message.metadata.tokens} tokens` : ''}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        )}
      </div>

      {isUser && (
        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-700">
          <User className="h-3.5 w-3.5" aria-hidden="true" />
        </div>
      )}
    </div>
  );
}
