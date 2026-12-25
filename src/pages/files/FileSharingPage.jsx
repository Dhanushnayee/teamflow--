import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import FilePermissionManager from '../../components/files/FilePermissionManager.jsx';
import { useDocumentMetadata } from '../../hooks/useDocumentMetadata.js';
import {
  getFile,
  listFilePermissions,
  revokeFilePermission,
  shareFile,
  updateFilePermission,
} from '../../services/fileService.js';

export default function FileSharingPage() {
  const { fileId } = useParams();
  const { members } = useDocumentMetadata();

  const [file, setFile] = useState(null);
  const [permissions, setPermissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    try {
      const [fileRes, permRes] = await Promise.all([
        getFile(fileId, signal),
        listFilePermissions(fileId, signal),
      ]);
      setFile(fileRes);
      setPermissions(permRes.results || []);
    } catch (err) {
      if (signal?.aborted) return;
      setError(err?.response?.data?.message || 'Unable to load sharing settings.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [fileId]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function handleShare(payload) {
    await shareFile(fileId, payload);
    await load();
  }

  async function handleUpdatePermission(permissionId, permission) {
    await updateFilePermission(permissionId, { permission });
    await load();
  }

  async function handleRevokePermission(permissionId) {
    await revokeFilePermission(permissionId);
    await load();
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-xs text-slate-500">
        Loading sharing settings...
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
          Sharing Settings — {file.name}
        </h1>
        <p className="text-xs text-slate-500">
          Manage who in your organization can view, edit, or manage this document.
        </p>
      </header>

      <FilePermissionManager
        file={file}
        permissions={permissions}
        members={members}
        onShare={handleShare}
        onUpdatePermission={handleUpdatePermission}
        onRevokePermission={handleRevokePermission}
      />
    </div>
  );
}
