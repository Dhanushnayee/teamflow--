import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, History, Save, Share2, Trash2 } from 'lucide-react';
import { FILE_PERMISSION_STYLE, formatBytes } from '../../utils/fileHelpers.js';
import { formatRelativeTimestamp } from '../../utils/organizationHelpers.js';

export default function FileDetailsPanel({
  file,
  folders = [],
  onUpdate,
  onDownload,
  onDelete,
  saving = false,
}) {
  const [name, setName] = useState(file?.name || '');
  const [folderId, setFolderId] = useState(file?.folder ? String(file.folder) : '');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    setName(file?.name || '');
    setFolderId(file?.folder ? String(file.folder) : '');
  }, [file?.id, file?.name, file?.folder]);

  if (!file) return null;

  const canEdit = file.my_permission === 'owner' || file.my_permission === 'editor';
  const canDelete = file.my_permission === 'owner';
  const permClass =
    FILE_PERMISSION_STYLE[file.my_permission] || FILE_PERMISSION_STYLE.viewer;

  async function handleSave(e) {
    e.preventDefault();
    setFeedback('');
    if (!name.trim()) {
      setFeedback('File name cannot be empty.');
      return;
    }
    try {
      await onUpdate?.({
        name: name.trim(),
        folder: folderId ? Number(folderId) : null,
      });
      setFeedback('Changes saved.');
    } catch (err) {
      setFeedback(err?.response?.data?.message || 'Could not update file.');
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Quick Actions
          </h2>
          {file.my_permission && (
            <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${permClass}`}>
              {file.my_permission}
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 gap-2">
          <button
            type="button"
            onClick={() => onDownload?.(file)}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download v{file.current_version}
          </button>
          <div className="grid grid-cols-2 gap-2">
            <Link
              to={`/files/${file.id}/versions`}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              Versions
            </Link>
            <Link
              to={`/files/${file.id}/sharing`}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              Sharing
            </Link>
          </div>
          {canDelete && onDelete && (
            <button
              type="button"
              onClick={() => onDelete(file)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Delete File
            </button>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          File Information
        </h2>
        <dl className="space-y-2 text-xs">
          <div className="flex items-start justify-between gap-2">
            <dt className="text-slate-500">Original Name</dt>
            <dd className="max-w-[180px] truncate text-right font-medium text-slate-800" title={file.original_filename}>
              {file.original_filename}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-slate-500">Format</dt>
            <dd className="font-mono uppercase text-slate-800">{file.extension}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-slate-500">Size</dt>
            <dd className="font-medium text-slate-800 tabular-nums">{formatBytes(file.size)}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-slate-500">Version</dt>
            <dd className="font-medium text-slate-800 tabular-nums">v{file.current_version}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-slate-500">Uploaded By</dt>
            <dd className="font-medium text-slate-800">{file.uploaded_by_name}</dd>
          </div>
          <div className="flex items-center justify-between gap-2">
            <dt className="text-slate-500">Updated</dt>
            <dd className="text-slate-700 tabular-nums">{formatRelativeTimestamp(file.updated_at)}</dd>
          </div>
          {file.project_name && (
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-500">Project</dt>
              <dd className="font-medium text-slate-800">{file.project_name}</dd>
            </div>
          )}
          {file.team_name && (
            <div className="flex items-center justify-between gap-2">
              <dt className="text-slate-500">Team</dt>
              <dd className="font-medium text-slate-800">{file.team_name}</dd>
            </div>
          )}
        </dl>
      </div>

      {canEdit && (
        <form onSubmit={handleSave} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Rename or Move
          </h2>
          <div>
            <label htmlFor="file-rename-input" className="mb-1 block text-[11px] font-medium text-slate-600">
              Display Name
            </label>
            <input
              id="file-rename-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="file-folder-select" className="mb-1 block text-[11px] font-medium text-slate-600">
              Folder Location
            </label>
            <select
              id="file-folder-select"
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              <option value="">No Folder (Root)</option>
              {folders.map((fld) => (
                <option key={fld.id} value={String(fld.id)}>
                  {fld.name}
                </option>
              ))}
            </select>
          </div>
          {feedback && (
            <p className={`text-[11px] ${feedback === 'Changes saved.' ? 'text-emerald-600' : 'text-rose-600'}`}>
              {feedback}
            </p>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      )}
    </div>
  );
}
