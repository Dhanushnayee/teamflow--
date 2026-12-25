import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Folder, FolderPlus, Pencil, Trash2, Upload } from 'lucide-react';
import FileGrid from '../../components/files/FileGrid.jsx';
import FilePreview from '../../components/files/FilePreview.jsx';
import FileUploadDropzone from '../../components/files/FileUploadDropzone.jsx';
import FolderBreadcrumb from '../../components/files/FolderBreadcrumb.jsx';
import {
  createFolder,
  deleteFolder,
  getFolderContents,
  triggerSecureDownload,
  updateFolder,
  uploadFile,
} from '../../services/fileService.js';

export default function FolderDetailsPage() {
  const { folderId } = useParams();
  const navigate = useNavigate();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [newSubName, setNewSubName] = useState('');
  const [showSubForm, setShowSubForm] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [previewFile, setPreviewFile] = useState(null);

  const load = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    try {
      const res = await getFolderContents(folderId, signal);
      setData(res);
      setNameDraft(res.folder?.name || '');
    } catch (err) {
      if (signal?.aborted) return;
      setError(err?.response?.data?.message || 'Unable to load folder.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [folderId]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  async function handleRename(e) {
    e.preventDefault();
    setFeedback('');
    try {
      await updateFolder(folderId, { name: nameDraft.trim() });
      setEditingName(false);
      await load();
    } catch (err) {
      setFeedback(err?.response?.data?.message || 'Could not rename folder.');
    }
  }

  async function handleDeleteFolder() {
    setFeedback('');
    try {
      await deleteFolder(folderId);
      const parentId = data?.folder?.parent_folder;
      navigate(parentId ? `/files/folders/${parentId}` : '/files');
    } catch (err) {
      setFeedback(err?.response?.data?.message || 'Cannot delete this folder.');
    }
  }

  async function handleCreateSubfolder(e) {
    e.preventDefault();
    setFeedback('');
    try {
      await createFolder({
        organization: data?.folder?.organization || 1,
        parent_folder: Number(folderId),
        name: newSubName.trim(),
      });
      setNewSubName('');
      setShowSubForm(false);
      await load();
    } catch (err) {
      setFeedback(err?.response?.data?.message || 'Could not create subfolder.');
    }
  }

  async function handleUploadFile(file, onProgress) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('organization', String(data?.folder?.organization || 1));
    formData.append('folder', String(folderId));
    await uploadFile(formData, {
      onUploadProgress: (evt) => {
        if (evt.total) onProgress?.(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
      },
    });
    await load();
  }

  async function handleDownload(file) {
    await triggerSecureDownload(file.id, file.original_filename || file.name);
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-xs text-slate-500">
        Loading folder...
      </div>
    );
  }

  if (error || !data?.folder) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center space-y-3">
        <p className="text-sm font-semibold text-rose-700">{error || 'Folder not found.'}</p>
        <Link to="/files" className="text-xs font-medium text-blue-700 underline">
          Back to All Files
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <FolderBreadcrumb breadcrumb={data.breadcrumb || []} />

      <header className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5">
        <div className="min-w-0 flex-1 space-y-1">
          {editingName ? (
            <form onSubmit={handleRename} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                aria-label="Folder name"
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setEditingName(false)}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
            </form>
          ) : (
            <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight text-slate-900">
              <Folder className="h-5 w-5 text-amber-500" aria-hidden="true" />
              {data.folder.name}
            </h1>
          )}
          {data.folder.description && (
            <p className="text-xs text-slate-500">{data.folder.description}</p>
          )}
          {feedback && <p className="text-xs font-medium text-rose-600">{feedback}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSubForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
            New Subfolder
          </button>
          <button
            type="button"
            onClick={() => setShowUpload((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Upload Here
          </button>
          <button
            type="button"
            onClick={() => setEditingName(true)}
            aria-label="Rename folder"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleDeleteFolder}
            aria-label="Delete folder"
            className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {showSubForm && (
        <form
          onSubmit={handleCreateSubfolder}
          className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-4"
        >
          <input
            type="text"
            value={newSubName}
            onChange={(e) => setNewSubName(e.target.value)}
            placeholder="Subfolder name..."
            className="min-w-[220px] flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={newSubName.trim().length < 2}
            className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            Create Subfolder
          </button>
        </form>
      )}

      {showUpload && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <FileUploadDropzone onUploadFile={handleUploadFile} />
        </div>
      )}

      {(data.subfolders || []).length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Subfolders ({data.subfolders.length})
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {data.subfolders.map((sub) => (
              <Link
                key={sub.id}
                to={`/files/folders/${sub.id}`}
                className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 hover:border-blue-300"
              >
                <Folder className="h-5 w-5 shrink-0 text-amber-500" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-900">{sub.name}</p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {sub.file_count} files · {sub.subfolder_count} subfolders
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Files ({(data.files || []).length})
        </h2>
        {(data.files || []).length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
            <p className="text-sm font-semibold text-slate-800">This folder is empty</p>
            <p className="mt-1 text-xs text-slate-500">
              Upload files here or create a subfolder to organize documents.
            </p>
          </div>
        ) : (
          <FileGrid
            files={data.files}
            onDownload={handleDownload}
            onPreview={setPreviewFile}
          />
        )}
      </section>

      {previewFile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewFile.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-4xl rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="truncate text-sm font-semibold text-slate-900">{previewFile.name}</h3>
              <button
                type="button"
                onClick={() => setPreviewFile(null)}
                className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Close
              </button>
            </div>
            <FilePreview file={previewFile} onDownload={handleDownload} />
          </div>
        </div>
      )}
    </div>
  );
}
