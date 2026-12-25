import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import FileVersionHistory from '../../components/files/FileVersionHistory.jsx';
import {
  getFile,
  listFileVersions,
  restoreFileVersion,
  triggerSecureDownload,
  uploadFileVersion,
} from '../../services/fileService.js';

export default function FileVersionHistoryPage() {
  const { fileId } = useParams();
  const [file, setFile] = useState(null);
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    try {
      const [fileRes, verRes] = await Promise.all([
        getFile(fileId, signal),
        listFileVersions(fileId, signal),
      ]);
      setFile(fileRes);
      setVersions(verRes.results || []);
    } catch (err) {
      if (signal?.aborted) return;
      setError(err?.response?.data?.message || 'Unable to load version history.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [fileId]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function handleUploadVersion(selectedFile, changeNote, onProgress) {
    const formData = new FormData();
    formData.append('file', selectedFile);
    if (changeNote) formData.append('change_note', changeNote);
    await uploadFileVersion(fileId, formData, {
      onUploadProgress: (evt) => {
        if (evt.total) onProgress?.(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
      },
    });
    await load();
  }

  async function handleDownloadVersion(version) {
    await triggerSecureDownload(fileId, version.original_filename, { versionId: version.id });
  }

  async function handleRestoreVersion(version) {
    await restoreFileVersion(fileId, version.id);
    await load();
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-xs text-slate-500">
        Loading version history...
      </div>
    );
  }

  if (error || !file) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center space-y-3">
        <p className="text-sm font-semibold text-rose-700">{error || 'Document not found.'}</p>
        <Link to="/files" className="text-xs font-medium text-blue-700 underline">
          Back to All Files
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to={`/files/${file.id}`}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-blue-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to {file.name}
        </Link>
      </div>

      <header className="space-y-1">
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Version History — {file.name}
        </h1>
        <p className="text-xs text-slate-500">
          Upload revisions without overwriting history, download older versions, or restore a previous release as a new version.
        </p>
      </header>

      <FileVersionHistory
        file={file}
        versions={versions}
        onUploadVersion={handleUploadVersion}
        onDownloadVersion={handleDownloadVersion}
        onRestoreVersion={handleRestoreVersion}
      />
    </div>
  );
}
