import { useRef, useState } from 'react';
import { Download, FileText, Paperclip, Trash2, Upload } from 'lucide-react';
import ConfirmDialog from '../organization/ConfirmDialog.jsx';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import {
  deleteTaskAttachment,
  uploadTaskAttachment,
} from '../../services/taskService.js';
import { formatRelativeTimestamp } from '../../utils/organizationHelpers.js';
import {
  ALLOWED_UPLOAD_ACCEPT,
  DEMO_ACTOR_ID,
  formatFileSize,
  MAX_UPLOAD_BYTES,
} from '../../utils/taskHelpers.js';

export default function TaskAttachments({
  taskId,
  attachments = [],
  actorId = DEMO_ACTOR_ID,
  onChange,
  onToast,
}) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  async function handleFileSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');

    if (file.size === 0) {
      setError('Selected file is empty.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError('File exceeds the 5 MB maximum upload limit.');
      e.target.value = '';
      return;
    }

    setUploading(true);
    try {
      await uploadTaskAttachment(taskId, file, actorId);
      onToast?.(`Uploaded ${file.name}.`);
      await onChange?.();
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to upload file.'));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await deleteTaskAttachment(taskId, pendingDelete.id, actorId);
      setPendingDelete(null);
      onToast?.('Attachment removed.');
      await onChange?.();
    } catch (err) {
      onToast?.(extractApiErrorMessage(err, 'Failed to delete attachment.'), 'error');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          Max 5 MB · PDF, images, Office, CSV, JSON, TXT, ZIP
        </p>
        <input
          ref={inputRef}
          type="file"
          accept={ALLOWED_UPLOAD_ACCEPT}
          onChange={handleFileSelect}
          className="hidden"
          aria-label="Upload attachment"
        />
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
        >
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
          {uploading ? 'Uploading...' : 'Attach File'}
        </button>
      </div>

      {error && (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {error}
        </p>
      )}

      {attachments.length === 0 ? (
        <div className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-slate-200 px-4 py-6 text-xs text-slate-500">
          <Paperclip className="h-4 w-4 text-slate-400" aria-hidden="true" />
          No files attached to this task.
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
          {attachments.map((att) => {
            const downloadHref =
              att.download_url ||
              `/api/tasks/${taskId}/attachments/${att.id}/download/`;
            return (
              <li
                key={att.id}
                className="flex items-center justify-between gap-3 px-3 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                    <FileText className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-slate-800">
                      {att.original_filename}
                    </p>
                    <p className="text-[11px] text-slate-400 tabular-nums">
                      {formatFileSize(att.file_size)}
                      {att.uploaded_by_details?.full_name
                        ? ` · ${att.uploaded_by_details.full_name}`
                        : ''}
                      {att.uploaded_at ? ` · ${formatRelativeTimestamp(att.uploaded_at)}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <a
                    href={downloadHref}
                    download={att.original_filename}
                    aria-label={`Download ${att.original_filename}`}
                    className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-blue-700"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setPendingDelete(att)}
                    aria-label={`Delete ${att.original_filename}`}
                    className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Remove attachment"
        description={
          pendingDelete
            ? `Permanently delete "${pendingDelete.original_filename}" from this task?`
            : ''
        }
        confirmLabel="Remove File"
        isDestructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleting && setPendingDelete(null)}
      />
    </div>
  );
}
