import { useState } from 'react';
import { Send } from 'lucide-react';

export default function AIInputComposer({
  onSend,
  disabled = false,
  streaming = true,
  onToggleStreaming,
  placeholder = 'Ask TeamFlow Assistant about your tasks, projects, meetings, or documents...',
}) {
  const [text, setText] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || disabled) return;
    setText('');
    await onSend?.(trimmed);
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
      <textarea
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={handleKeyDown}
        disabled={disabled}
        placeholder={placeholder}
        className="w-full resize-none border-0 bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none"
      />
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
        <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer">
          <input
            type="checkbox"
            checked={streaming}
            onChange={(e) => onToggleStreaming?.(e.target.checked)}
          />
          Stream responses
        </label>
        <button
          type="submit"
          disabled={disabled || !text.trim()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
          Send
        </button>
      </div>
    </form>
  );
}
