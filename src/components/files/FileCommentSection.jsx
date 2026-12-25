import { useState } from 'react';
import { MessageSquare, Pencil, Reply, Send, Trash2 } from 'lucide-react';
import { formatRelativeTimestamp } from '../../utils/organizationHelpers.js';

export default function FileCommentSection({
  comments = [],
  currentActorId,
  isAdmin = false,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
}) {
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState('');
  const [error, setError] = useState('');

  const topLevel = comments.filter((c) => !c.parent_comment);
  const repliesByParent = new Map();
  for (const c of comments) {
    if (c.parent_comment) {
      if (!repliesByParent.has(c.parent_comment)) repliesByParent.set(c.parent_comment, []);
      repliesByParent.get(c.parent_comment).push(c);
    }
  }

  async function handleNewComment(e) {
    e.preventDefault();
    if (!draft.trim()) return;
    setError('');
    try {
      await onAddComment?.({ content: draft.trim() });
      setDraft('');
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to post comment.');
    }
  }

  async function handleReplySubmit(parentId) {
    if (!replyText.trim()) return;
    setError('');
    try {
      await onAddComment?.({ content: replyText.trim(), parent_comment: parentId });
      setReplyTo(null);
      setReplyText('');
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to post reply.');
    }
  }

  async function handleEditSave(commentId) {
    if (!editText.trim()) return;
    setError('');
    try {
      await onUpdateComment?.(commentId, editText.trim());
      setEditingId(null);
      setEditText('');
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to update comment.');
    }
  }

  function renderComment(comment, isReply = false) {
    const isOwn = Number(comment.user) === Number(currentActorId);
    const canDelete = isOwn || isAdmin;
    const isEditing = editingId === comment.id;

    return (
      <div
        key={comment.id}
        className={`rounded-lg border p-3 ${
          isReply ? 'ml-6 border-slate-100 bg-slate-50/70' : 'border-slate-200 bg-white'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs font-semibold text-slate-900">
            {comment.user_name}
            <span className="ml-2 font-normal text-[11px] text-slate-400 tabular-nums">
              {formatRelativeTimestamp(comment.created_at)}
            </span>
          </p>
          <div className="flex items-center gap-1">
            {!isReply && (
              <button
                type="button"
                onClick={() => {
                  setReplyTo(replyTo === comment.id ? null : comment.id);
                  setReplyText('');
                }}
                aria-label="Reply to comment"
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-blue-600 cursor-pointer"
              >
                <Reply className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            {isOwn && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(comment.id);
                  setEditText(comment.content);
                }}
                aria-label="Edit comment"
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={() => onDeleteComment?.(comment.id)}
                aria-label="Delete comment"
                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {isEditing ? (
          <div className="mt-2 space-y-2">
            <textarea
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              rows={2}
              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleEditSave(comment.id)}
                className="rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-700 cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        ) : (
          <p className="mt-1.5 whitespace-pre-wrap text-xs text-slate-700">{comment.content}</p>
        )}

        {replyTo === comment.id && (
          <div className="mt-2.5 flex gap-2">
            <input
              type="text"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Write a reply..."
              className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleReplySubmit(comment.id)}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
            >
              Reply
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
      <div className="flex items-center gap-2">
        <MessageSquare className="h-4 w-4 text-slate-500" aria-hidden="true" />
        <h2 className="text-sm font-semibold text-slate-900">
          Document Discussion ({comments.length})
        </h2>
      </div>

      <form onSubmit={handleNewComment} className="space-y-2">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={2}
          placeholder="Add a comment or review note about this document..."
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
        />
        <div className="flex items-center justify-between gap-2">
          {error ? <p className="text-xs text-rose-600">{error}</p> : <span />}
          <button
            type="submit"
            disabled={!draft.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            Post Comment
          </button>
        </div>
      </form>

      {topLevel.length === 0 ? (
        <p className="py-4 text-center text-xs text-slate-400">
          No comments yet. Start a review thread above.
        </p>
      ) : (
        <div className="space-y-2.5">
          {topLevel.map((comment) => (
            <div key={comment.id} className="space-y-2">
              {renderComment(comment, false)}
              {(repliesByParent.get(comment.id) || []).map((reply) =>
                renderComment(reply, true)
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
