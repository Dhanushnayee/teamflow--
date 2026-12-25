import { useState } from 'react';
import { MessageSquarePlus, Pencil, Trash2 } from 'lucide-react';

export default function AIConversationList({
  conversations = [],
  activeId = null,
  onSelect,
  onCreate,
  onRename,
  onDelete,
}) {
  const [editingId, setEditingId] = useState(null);
  const [draftTitle, setDraftTitle] = useState('');

  async function saveRename(id) {
    const trimmed = draftTitle.trim();
    setEditingId(null);
    if (trimmed) await onRename?.(id, trimmed);
  }

  return (
    <aside className="rounded-xl border border-slate-200 bg-white p-3 space-y-3 h-fit">
      <button
        type="button"
        onClick={() => onCreate?.()}
        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
      >
        <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
        New Conversation
      </button>

      {conversations.length === 0 ? (
        <p className="px-2 py-4 text-center text-xs text-slate-400">No saved conversations yet.</p>
      ) : (
        <ul className="space-y-1">
          {conversations.map((conv) => {
            const active = activeId === conv.id;
            return (
              <li
                key={conv.id}
                className={`group rounded-lg px-2.5 py-2 text-xs transition-colors ${
                  active ? 'bg-blue-50 text-blue-700' : 'hover:bg-slate-50 text-slate-700'
                }`}
              >
                {editingId === conv.id ? (
                  <input
                    autoFocus
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    onBlur={() => saveRename(conv.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') saveRename(conv.id);
                      if (e.key === 'Escape') setEditingId(null);
                    }}
                    className="w-full rounded border border-blue-300 bg-white px-2 py-1 text-xs text-slate-900"
                  />
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelect?.(conv.id)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <p className="truncate font-medium">{conv.title}</p>
                      <p className="text-[10px] text-slate-400 tabular-nums">
                        {conv.message_count ?? 0} messages
                      </p>
                    </button>
                    <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100 shrink-0">
                      <button
                        type="button"
                        aria-label={`Rename ${conv.title}`}
                        onClick={() => {
                          setEditingId(conv.id);
                          setDraftTitle(conv.title);
                        }}
                        className="rounded p-1 hover:bg-white cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${conv.title}`}
                        onClick={() => onDelete?.(conv.id)}
                        className="rounded p-1 hover:bg-white hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
