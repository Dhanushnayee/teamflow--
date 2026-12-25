import { useState } from 'react';
import { Pencil, Send, Trash2, X, Check } from 'lucide-react';
import ConfirmDialog from '../organization/ConfirmDialog.jsx';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import {
  addTaskComment,
  deleteTaskComment,
  updateTaskComment,
} from '../../services/taskService.js';
import { formatRelativeTimestamp, getInitials } from '../../utils/organizationHelpers.js';
import { DEMO_ACTOR_ID } from '../../utils/taskHelpers.js';

export default function TaskComments({
  taskId,
  comments = [],
  actorId = DEMO_ACTOR_ID,
  onChange,
  onToast,
}) {
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingText, setEditingText] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  async function handleAdd(e) {
    e.preventDefault();
    const cleaned = content.trim();
    if (!cleaned) {
      setError('Enter a comment before posting.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await addTaskComment(taskId, { content: cleaned }, actorId);
      setContent('');
      onToast?.('Comment added.');
      await onChange?.();
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to add comment.'));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveEdit(commentId) {
    const cleaned = editingText.trim();
    if (!cleaned) {
      onToast?.('Comment cannot be empty.', 'error');
      return;
    }
    setSavingEdit(true);
    try {
      await updateTaskComment(taskId, commentId, { content: cleaned }, actorId);
      setEditingId(null);
      setEditingText('');
      onToast?.('Comment updated.');
      await onChange?.();
    } catch (err) {
      onToast?.(extractApiErrorMessage(err, 'Failed to update comment.'), 'error');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteTaskComment(taskId, pendingDelete.id, actorId);
      setPendingDelete(null);
      onToast?.('Comment deleted.');
      await onChange?.();
    } catch (err) {
      onToast?.(extractApiErrorMessage(err, 'Failed to delete comment.'), 'error');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleAdd} className="space-y-2">
        <textarea
          rows={2}
          value={content}
          onChange={(e) => {
            setContent(e.target.value);
            if (error) setError('');
          }}
          placeholder="Write a comment or status update..."
          aria-label="New comment"
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        />
        {error && <p className="text-xs text-rose-600">{error}</p>}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            {submitting ? 'Posting...' : 'Post Comment'}
          </button>
        </div>
      </form>

      {comments.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
          No comments yet. Start the discussion above.
        </p>
      ) : (
        <ul className="space-y-3">
          {comments.map((comment) => {
            const authorName = comment.author_details?.full_name || 'Unknown';
            const isOwn = Number(comment.author) === Number(actorId);
            const isEditing = editingId === comment.id;

            return (
              <li
                key={comment.id}
                className="rounded-lg border border-slate-200 bg-slate-50/50 p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[10px] font-semibold text-blue-700">
                      {getInitials(authorName)}
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-slate-800">{authorName}</p>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {formatRelativeTimestamp(comment.created_at)}
                        {comment.updated_at && comment.updated_at !== comment.created_at
                          ? ' · edited'
                          : ''}
                      </p>
                    </div>
                  </div>
                  {isOwn && !isEditing && (
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(comment.id);
                          setEditingText(comment.content);
                        }}
                        aria-label="Edit comment"
                        className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(comment)}
                        aria-label="Delete comment"
                        className="rounded p-1 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>

                {isEditing ? (
                  <div className="mt-2.5 space-y-2">
                    <textarea
                      rows={2}
                      value={editingText}
                      onChange={(e) => setEditingText(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setEditingText('');
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={savingEdit}
                        onClick={() => handleSaveEdit(comment.id)}
                        className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                      >
                        <Check className="h-3 w-3" aria-hidden="true" />
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                    {comment.content}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete comment"
        description="Are you sure you want to permanently remove this comment? This action cannot be undone."
        confirmLabel="Delete Comment"
        isDestructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setPendingDelete(null)}
      />
    </div>
  );
}
