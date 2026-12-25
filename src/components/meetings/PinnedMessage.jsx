import { Pin } from 'lucide-react';

export default function PinnedMessage({ message, onUnpin }) {
  if (!message) return null;

  return (
    <div className="flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs">
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 font-semibold text-amber-800">
            <Pin className="h-3 w-3" aria-hidden="true" />
            Pinned
          </span>
          {message.sender_name && (
            <span className="text-[11px] text-amber-700">{message.sender_name}</span>
          )}
          {message.topic && (
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
              #{message.topic}
            </span>
          )}
        </div>
        <p className="text-slate-800 whitespace-pre-line break-words">{message.content}</p>
      </div>
      {onUnpin && (
        <button
          type="button"
          onClick={() => onUnpin(message.id)}
          className="shrink-0 rounded-md border border-amber-200 bg-white px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100 cursor-pointer"
        >
          Unpin
        </button>
      )}
    </div>
  );
}
