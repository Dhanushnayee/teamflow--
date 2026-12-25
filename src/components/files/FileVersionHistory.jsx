import { useRef, useState } from 'react';
import { Download, RotateCcw, UploadCloud } from 'lucide-react';
import {
  ALLOWED_DOC_ACCEPT,
  formatBytes,
  validateDocumentFileClient,
} from '../../utils/fileHelpers.js';
import { formatRelativeTimestamp } from '../../utils/organizationHelpers.js';
import UploadProgress from './UploadProgress.jsx';

export default function FileVersionHistory({
  file,
  versions = [],
  onUploadVersion,
  onDownloadVersion,
  onRestoreVersion,
}) {
  const inputRef = useRef(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [changeNote, setChangeNote] = useState('');
  const [uploadState, setUploadState] = useState(null);
  const [restoringId, setRestoringId] = useState(null);
  const [error, setError] = useState('');

  const canUpload = file?.my_permission === 'owner' || file?.my_permission === 'editor';
  const canRestore = file?.my_permission === 'owner';

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!selectedFile) {
      setError('Select a file to upload as the new version.');
      return;
    }
    const validationErr = validateDocumentFileClient(selectedFile);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setUploadState({ filename: selectedFile.name, progress: 10, status: 'uploading', error: '' });
    try {
      await onUploadVersion?.(selectedFile, changeNote.trim(), (pct) => {
        setUploadState((prev) => (prev ? { ...prev, progress: pct } : null));
      });
      setUploadState({ filename: selectedFile.name, progress: 100, status: 'done', error: '' });
      setSelectedFile(null);
      setChangeNote('');
      if (inputRef.current) inputRef.current.value = '';
    } catch (err) {
      const msg = err?.response?.data?.message || 'Version upload failed.';
      setUploadState({ filename: selectedFile.name, progress: 0, status: 'error', error: msg });
    }
  }

  async function handleRestore(version) {
    setError('');
    setRestoringId(version.id);
    try {
      await onRestoreVersion?.(version);
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not restore this version.');
    } finally {
      setRestoringId(null);
    }
  }

  return (
    <div className="space-y-5">
      {canUpload && (
        <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Upload New Version</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Previous versions are preserved automatically. Current version: v{file?.current_version}.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <label htmlFor="version-file-input" className="mb-1 block text-xs font-medium text-slate-700">
                File
              </label>
              <input
                ref={inputRef}
                id="version-file-input"
                type="file"
                accept={ALLOWED_DOC_ACCEPT}
                onChange={(e) => {
                  setSelectedFile(e.target.files?.[0] || null);
                  setError('');
                }}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-blue-600 file:px-3 file:py-1 file:text-xs file:font-medium file:text-white hover:file:bg-blue-700"
              />
            </div>
            <div>
              <label htmlFor="version-note-input" className="mb-1 block text-xs font-medium text-slate-700">
                Change Note
              </label>
              <input
                id="version-note-input"
                type="text"
                value={changeNote}
                onChange={(e) => setChangeNote(e.target.value)}
                placeholder="Summarize what changed..."
                maxLength={255}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          {error && <p className="text-xs font-medium text-rose-600">{error}</p>}
          {uploadState && (
            <UploadProgress
              filename={uploadState.filename}
              progress={uploadState.progress}
              status={uploadState.status}
              error={uploadState.error}
            />
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!selectedFile || uploadState?.status === 'uploading'}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              <UploadCloud className="h-4 w-4" aria-hidden="true" />
              Upload Version
            </button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
          <h2 className="text-sm font-semibold text-slate-900">Version History ({versions.length})</h2>
        </div>

        {versions.length === 0 ? (
          <p className="px-5 py-8 text-center text-xs text-slate-500">No versions recorded yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {versions.map((ver) => {
              const isCurrent = ver.version_number === file?.current_version;
              return (
                <li
                  key={ver.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/70"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                        v{ver.version_number}
                      </span>
                      {isCurrent && (
                        <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-700">
                          Current
                        </span>
                      )}
                      <span className="truncate text-xs font-semibold text-slate-900">
                        {ver.original_filename}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">{ver.change_note || 'No change note provided.'}</p>
                    <p className="text-[11px] text-slate-400 tabular-nums">
                      Uploaded by {ver.uploaded_by_name} · {formatBytes(ver.size)} · {formatRelativeTimestamp(ver.created_at)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onDownloadVersion?.(ver)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Download
                    </button>
                    {canRestore && !isCurrent && (
                      <button
                        type="button"
                        onClick={() => handleRestore(ver)}
                        disabled={restoringId === ver.id}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-50 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        {restoringId === ver.id ? 'Restoring...' : 'Restore'}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
