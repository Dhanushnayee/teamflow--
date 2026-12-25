import { memo, useState } from 'react';
import { Check, Pencil, RotateCcw, Trash2, X } from 'lucide-react';
import AttachmentPreview from './AttachmentPreview.jsx';
import ReadReceipt from './ReadReceipt.jsx';
import {
  formatAvatarTone,
  formatMessageTime,
  getInitials,
} from '../../utils/chatHelpers.js';

function MessageBubble({
  message,
  isOwn = false,
  canDelete = false,
  showHeader = true,
  onEdit,
  onDelete,
  onRetry,
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content || '');
  const [saving, setSaving] = useState(false);

  if (message.message_type === 'SYSTEM') {
    return (
      <div className="my-2 flex justify-center">
        <span className="text-xs text-slate-400">{message.content}</span>
      </div>
    );
  }

  const senderName = message.sender_detail?.full_name || 'Member';
  const isDeleted = Boolean(message.is_deleted);

  const handleSave = async () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      await onEdit?.(message.id, trimmed);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={`group flex items-start gap-2.5 px-4 sm:px-5 ${
        showHeader ? 'mt-3' : 'mt-1'
      } ${isOwn ? 'flex-row-reverse' : 'flex-row'}`}
    >
      {showHeader ? (
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${formatAvatarTone(
            message.sender || 0
          )}`}
          aria-hidden="true"
        >
          {getInitials(senderName)}
        </div>
      ) : (
        <div className="w-8 shrink-0" aria-hidden="true" />
      )}

      <div
        className={`flex max-w-[78%] flex-col sm:max-w-[68%] ${
          isOwn ? 'items-end' : 'items-start'
        }`}
      >
        {showHeader ? (
          <div
            className={`mb-1 flex items-center gap-2 text-xs ${
              isOwn ? 'flex-row-reverse' : 'flex-row'
            }`}
          >
            <span className="font-semibold text-slate-900">{senderName}</span>
            <span className="tabular-nums text-[11px] text-slate-400">
              {formatMessageTime(message.created_at)}
            </span>
          </div>
        ) : null}

        {editing ? (
          <div className="w-full min-w-[240px] rounded-xl border border-blue-300 bg-white p-2 shadow-sm">
            <textarea
              rows={2}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSave();
                } else if (e.key === 'Escape') {
                  setEditing(false);
                  setDraft(message.content || '');
                }
              }}
              className="w-full resize-none bg-transparent text-sm text-slate-900 focus:outline-none"
            />
            <div className="mt-1.5 flex items-center justify-end gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setDraft(message.content || '');
                }}
                className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cancel</span>
              </button>
              <button
                type="button"
                disabled={saving || !draft.trim()}
                onClick={handleSave}
                className="inline-flex h-7 items-center gap-1 rounded-md bg-blue-600 px-2.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save</span>
              </button>
            </div>
          </div>
        ) : (
          <div
            className={`relative rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
              isDeleted
                ? 'border border-dashed border-slate-300 bg-slate-50 italic text-slate-500'
                : isOwn
                  ? message.localStatus === 'failed'
                    ? 'bg-rose-50 text-rose-900 border border-rose-200'
                    : 'bg-blue-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-800'
            }`}
          >
            {message.content ? (
              <p className="whitespace-pre-wrap break-words">{message.content}</p>
            ) : null}

            {!isDeleted && Array.isArray(message.attachments) && message.attachments.length > 0 ? (
              <div className="space-y-1.5">
                {message.attachments.map((att) => (
                  <AttachmentPreview key={att.id} attachment={att} />
                ))}
              </div>
            ) : null}
          </div>
        )}

        <div
          className={`mt-1 flex items-center gap-2 text-[11px] text-slate-400 ${
            isOwn ? 'flex-row-reverse' : 'flex-row'
          }`}
        >
          {message.edited_at && !isDeleted ? <span>Edited</span> : null}
          {!showHeader ? (
            <span className="tabular-nums opacity-0 transition-opacity group-hover:opacity-100">
              {formatMessageTime(message.created_at)}
            </span>
          ) : null}
          {isOwn && !isDeleted ? (
            <ReadReceipt
              receipts={message.read_receipts}
              senderId={message.sender}
              status={message.localStatus || 'sent'}
            />
          ) : null}

          {message.localStatus === 'failed' && onRetry ? (
            <button
              type="button"
              onClick={() => onRetry(message)}
              className="inline-flex items-center gap-1 font-medium text-rose-600 hover:text-rose-700 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Retry</span>
            </button>
          ) : null}

          {!isDeleted && !editing && !message.localStatus ? (
            <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
              {isOwn && message.content ? (
                <button
                  type="button"
                  onClick={() => {
                    setDraft(message.content || '');
                    setEditing(true);
                  }}
                  aria-label="Edit message"
                  title="Edit"
                  className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                >
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                </button>
              ) : null}
              {isOwn || canDelete ? (
                <button
                  type="button"
                  onClick={() => onDelete?.(message.id)}
                  aria-label="Delete message"
                  title="Delete"
                  className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default memo(MessageBubble);
