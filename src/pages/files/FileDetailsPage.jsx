import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, History, Share2 } from 'lucide-react';
import FileActivityTimeline from '../../components/files/FileActivityTimeline.jsx';
import FileCommentSection from '../../components/files/FileCommentSection.jsx';
import FileDetailsPanel from '../../components/files/FileDetailsPanel.jsx';
import FilePreview from '../../components/files/FilePreview.jsx';
import FolderBreadcrumb from '../../components/files/FolderBreadcrumb.jsx';
import {
  addFileComment,
  deleteFile,
  deleteFileComment,
  getFile,
  listFileActivity,
  listFileComments,
  listFolders,
  triggerSecureDownload,
  updateFile,
  updateFileComment,
} from '../../services/fileService.js';
import { DEMO_ACTOR_ID } from '../../utils/taskHelpers.js';

export default function FileDetailsPage() {
  const { fileId } = useParams();
  const navigate = useNavigate();

  const [file, setFile] = useState(null);
  const [folders, setFolders] = useState([]);
  const [comments, setComments] = useState([]);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const loadAll = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    try {
      const [fileRes, fldRes, comRes, actRes] = await Promise.all([
        getFile(fileId, signal),
        listFolders({}, signal).catch(() => ({ results: [] })),
        listFileComments(fileId, signal).catch(() => ({ results: [] })),
        listFileActivity(fileId, signal).catch(() => ({ results: [] })),
      ]);
      setFile(fileRes);
      setFolders(fldRes.results || []);
      setComments(comRes.results || []);
      setActivities(actRes.results || []);
    } catch (err) {
      if (signal?.aborted) return;
      setError(err?.response?.data?.message || 'Unable to load file details.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [fileId]);

  useEffect(() => {
    const controller = new AbortController();
    loadAll(controller.signal);
    return () => controller.abort();
  }, [loadAll]);

  async function refreshActivityAndComments() {
    const [comRes, actRes] = await Promise.all([
      listFileComments(fileId).catch(() => ({ results: comments })),
      listFileActivity(fileId).catch(() => ({ results: activities })),
    ]);
    setComments(comRes.results || []);
    setActivities(actRes.results || []);
  }

  async function handleUpdate(payload) {
    setSaving(true);
    try {
      const updated = await updateFile(fileId, payload);
      setFile(updated);
      await refreshActivityAndComments();
    } finally {
      setSaving(false);
    }
  }

  async function handleDownload(target) {
    await triggerSecureDownload(target.id, target.original_filename || target.name);
    await refreshActivityAndComments();
  }

  async function handleDelete() {
    await deleteFile(fileId);
    navigate('/files');
  }

  async function handleAddComment(payload) {
    await addFileComment(fileId, payload);
    await refreshActivityAndComments();
  }

  async function handleUpdateComment(commentId, content) {
    await updateFileComment(commentId, { content });
    await refreshActivityAndComments();
  }

  async function handleDeleteComment(commentId) {
    await deleteFileComment(commentId);
    await refreshActivityAndComments();
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-xs text-slate-500">
        Loading document...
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
        <FolderBreadcrumb breadcrumb={file.breadcrumb || []} />
        <Link
          to="/files"
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-blue-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          All Files
        </Link>
      </div>

      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">{file.name}</h1>
          <p className="text-xs text-slate-500">
            Version {file.current_version} · Uploaded by {file.uploaded_by_name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to={`/files/${file.id}/versions`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            Version History
          </Link>
          <Link
            to={`/files/${file.id}/sharing`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            Sharing Settings
          </Link>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0 space-y-5">
          <FilePreview file={file} onDownload={handleDownload} />
          <FileCommentSection
            comments={comments}
            currentActorId={DEMO_ACTOR_ID}
            isAdmin={true}
            onAddComment={handleAddComment}
            onUpdateComment={handleUpdateComment}
            onDeleteComment={handleDeleteComment}
          />
          <FileActivityTimeline activities={activities} />
        </div>

        <aside>
          <FileDetailsPanel
            file={file}
            folders={folders}
            onUpdate={handleUpdate}
            onDownload={handleDownload}
            onDelete={handleDelete}
            saving={saving}
          />
        </aside>
      </div>
    </div>
  );
}
