import { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  LayoutGrid,
  List,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  createFolder,
  deleteFile,
  listFiles,
  listFolders,
  triggerSecureDownload,
  uploadFile,
} from '../../services/fileService.js';
import {
  FILE_SORT_OPTIONS,
  FILE_TYPE_FILTER_OPTIONS,
} from '../../utils/fileHelpers.js';
import { DEMO_ACTOR_ID } from '../../utils/taskHelpers.js';
import FileGrid from './FileGrid.jsx';
import FilePreview from './FilePreview.jsx';
import FileTable from './FileTable.jsx';
import FileUploadDropzone from './FileUploadDropzone.jsx';
import FolderBreadcrumb from './FolderBreadcrumb.jsx';
import FolderTree from './FolderTree.jsx';

export default function FileManager({
  scope = 'all',
  initialSort = '-updated_at',
  fixedProjectId = null,
  fixedTeamId = null,
  fixedFolderId = null,
  showFolderSidebar = true,
  allowUpload = true,
  rootLabel = 'All Files',
  projects = [],
  teams = [],
  members = [],
  actorId = DEMO_ACTOR_ID,
  emptyTitle = 'No files found',
  emptyDescription = 'Upload documents or adjust your active filters.',
}) {
  const [folders, setFolders] = useState([]);
  const [files, setFiles] = useState([]);
  const [meta, setMeta] = useState({ count: 0, page: 1, page_size: 12, total_pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [selectedFolderId, setSelectedFolderId] = useState(fixedFolderId);
  const [viewMode, setViewMode] = useState('grid');
  const [search, setSearch] = useState('');
  const [fileType, setFileType] = useState('all');
  const [projectFilter, setProjectFilter] = useState(fixedProjectId ? String(fixedProjectId) : 'all');
  const [teamFilter, setTeamFilter] = useState(fixedTeamId ? String(fixedTeamId) : 'all');
  const [uploaderFilter, setUploaderFilter] = useState('all');
  const [sharedOnly, setSharedOnly] = useState(false);
  const [sort, setSort] = useState(initialSort);
  const [page, setPage] = useState(1);

  const [showUploadPanel, setShowUploadPanel] = useState(false);
  const [showNewFolderModal, setShowNewFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderDesc, setNewFolderDesc] = useState('');
  const [folderError, setFolderError] = useState('');
  const [previewFile, setPreviewFile] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    setProjectFilter(fixedProjectId ? String(fixedProjectId) : 'all');
    setPage(1);
  }, [fixedProjectId]);

  useEffect(() => {
    setTeamFilter(fixedTeamId ? String(fixedTeamId) : 'all');
    setPage(1);
  }, [fixedTeamId]);

  useEffect(() => {
    setSelectedFolderId(fixedFolderId);
    setPage(1);
  }, [fixedFolderId]);

  const loadFolders = useCallback(async (signal) => {
    try {
      const data = await listFolders({}, signal, actorId);
      setFolders(data.results || []);
    } catch {
      // Keep existing folder list on transient error
    }
  }, [actorId]);

  const loadFiles = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    try {
      const params = {
        scope,
        sort,
        page,
        page_size: 12,
      };
      if (search.trim()) params.search = search.trim();
      if (fileType !== 'all') params.type = fileType;
      if (selectedFolderId) params.folder = selectedFolderId;
      if (projectFilter !== 'all') params.project = projectFilter;
      if (teamFilter !== 'all') params.team = teamFilter;
      if (uploaderFilter !== 'all') params.uploaded_by = uploaderFilter;
      if (sharedOnly) params.shared = 'true';

      const data = await listFiles(params, signal, actorId);
      setFiles(data.results || []);
      setMeta({
        count: data.count || 0,
        page: data.page || 1,
        page_size: data.page_size || 12,
        total_pages: data.total_pages || 1,
      });
    } catch (err) {
      if (signal?.aborted) return;
      setError(err?.response?.data?.message || 'Unable to load files.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [
    scope,
    sort,
    page,
    search,
    fileType,
    selectedFolderId,
    projectFilter,
    teamFilter,
    uploaderFilter,
    sharedOnly,
    actorId,
  ]);

  useEffect(() => {
    const controller = new AbortController();
    loadFolders(controller.signal);
    return () => controller.abort();
  }, [loadFolders]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => loadFiles(controller.signal), 120);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadFiles]);

  const breadcrumb = (() => {
    const chain = [];
    let curId = selectedFolderId ? Number(selectedFolderId) : null;
    const seen = new Set();
    while (curId && !seen.has(curId)) {
      seen.add(curId);
      const fld = folders.find((f) => Number(f.id) === curId);
      if (!fld) break;
      chain.unshift({ id: fld.id, name: fld.name });
      curId = fld.parent_folder ? Number(fld.parent_folder) : null;
    }
    return chain;
  })();

  async function handleUploadFile(file, onProgress) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('organization', '1');
    if (selectedFolderId) formData.append('folder', String(selectedFolderId));
    if (projectFilter !== 'all') formData.append('related_project', String(projectFilter));
    if (teamFilter !== 'all') formData.append('related_team', String(teamFilter));

    await uploadFile(formData, {
      actorId,
      onUploadProgress: (evt) => {
        if (evt.total) {
          onProgress?.(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
        }
      },
    });
    await Promise.all([loadFiles(), loadFolders()]);
  }

  async function handleCreateFolder(e) {
    e.preventDefault();
    setFolderError('');
    if (newFolderName.trim().length < 2) {
      setFolderError('Folder name must be at least 2 characters.');
      return;
    }
    try {
      await createFolder(
        {
          organization: 1,
          name: newFolderName.trim(),
          description: newFolderDesc.trim(),
          parent_folder: selectedFolderId || null,
          related_project: projectFilter !== 'all' ? Number(projectFilter) : null,
          related_team: teamFilter !== 'all' ? Number(teamFilter) : null,
        },
        actorId
      );
      setNewFolderName('');
      setNewFolderDesc('');
      setShowNewFolderModal(false);
      await loadFolders();
    } catch (err) {
      setFolderError(err?.response?.data?.message || 'Could not create folder.');
    }
  }

  async function handleDownload(file) {
    try {
      await triggerSecureDownload(file.id, file.original_filename || file.name, { actorId });
    } catch (err) {
      setError(err?.response?.data?.message || 'Download failed.');
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await deleteFile(deleteTarget.id, actorId);
      setDeleteTarget(null);
      await Promise.all([loadFiles(), loadFolders()]);
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not delete file.');
    }
  }

  return (
    <div className="space-y-4">
      <div className={`grid grid-cols-1 gap-5 ${showFolderSidebar ? 'lg:grid-cols-[240px_1fr]' : ''}`}>
        {showFolderSidebar && (
          <aside className="space-y-3">
            <FolderTree
              folders={folders}
              selectedFolderId={selectedFolderId}
              onSelectFolder={(fid) => {
                setSelectedFolderId(fid);
                setPage(1);
              }}
              onCreateFolder={() => {
                setFolderError('');
                setShowNewFolderModal(true);
              }}
            />
          </aside>
        )}

        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <FolderBreadcrumb
              breadcrumb={breadcrumb}
              rootLabel={rootLabel}
              onSelectFolder={(fid) => {
                setSelectedFolderId(fid);
                setPage(1);
              }}
            />

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setFolderError('');
                  setShowNewFolderModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                New Folder
              </button>
              {allowUpload && (
                <button
                  type="button"
                  onClick={() => setShowUploadPanel((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  {showUploadPanel ? 'Hide Upload' : 'Upload File'}
                </button>
              )}
            </div>
          </div>

          {allowUpload && showUploadPanel && (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <FileUploadDropzone onUploadFile={handleUploadFile} />
            </div>
          )}

          {/* Filter Toolbar */}
          <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search documents by name..."
                  aria-label="Search documents"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </div>

              <select
                aria-label="Filter by file type"
                value={fileType}
                onChange={(e) => {
                  setFileType(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
              >
                {FILE_TYPE_FILTER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              {!fixedProjectId && projects.length > 0 && (
                <select
                  aria-label="Filter by project"
                  value={projectFilter}
                  onChange={(e) => {
                    setProjectFilter(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
                >
                  <option value="all">All Projects</option>
                  {projects.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {p.name}
                    </option>
                  ))}
                </select>
              )}

              {!fixedTeamId && teams.length > 0 && (
                <select
                  aria-label="Filter by team"
                  value={teamFilter}
                  onChange={(e) => {
                    setTeamFilter(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
                >
                  <option value="all">All Teams</option>
                  {teams.map((t) => (
                    <option key={t.id} value={String(t.id)}>
                      {t.name}
                    </option>
                  ))}
                </select>
              )}

              {members.length > 0 && (
                <select
                  aria-label="Filter by uploader"
                  value={uploaderFilter}
                  onChange={(e) => {
                    setUploaderFilter(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
                >
                  <option value="all">Any Uploader</option>
                  {members.map((m) => (
                    <option key={m.id} value={String(m.id)}>
                      {m.full_name}
                    </option>
                  ))}
                </select>
              )}

              <select
                aria-label="Sort files"
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
              >
                {FILE_SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sharedOnly}
                  onChange={(e) => {
                    setSharedOnly(e.target.checked);
                    setPage(1);
                  }}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                />
                Shared
              </label>

              <div className="ml-auto flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Grid view"
                  aria-pressed={viewMode === 'grid'}
                  className={`rounded-md p-1.5 cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  aria-pressed={viewMode === 'list'}
                  className={`rounded-md p-1.5 cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <List className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-xs text-slate-500">
              Loading documents...
            </div>
          ) : files.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
              <p className="text-sm font-semibold text-slate-800">{emptyTitle}</p>
              <p className="mt-1 text-xs text-slate-500">{emptyDescription}</p>
              {allowUpload && (
                <button
                  type="button"
                  onClick={() => setShowUploadPanel(true)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Upload File
                </button>
              )}
            </div>
          ) : viewMode === 'grid' ? (
            <FileGrid
              files={files}
              onDownload={handleDownload}
              onPreview={setPreviewFile}
            />
          ) : (
            <FileTable
              files={files}
              onDownload={handleDownload}
              onPreview={setPreviewFile}
              onDelete={setDeleteTarget}
            />
          )}

          {/* Pagination */}
          {meta.total_pages > 1 && (
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
              <span className="tabular-nums">
                Showing {files.length} of {meta.count} documents (Page {meta.page} of {meta.total_pages})
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={meta.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={meta.page >= meta.total_pages}
                  onClick={() => setPage((p) => Math.min(meta.total_pages, p + 1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Create Folder Modal */}
      {showNewFolderModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-folder-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <form
            onSubmit={handleCreateFolder}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 id="new-folder-title" className="text-sm font-semibold text-slate-900">
                Create New Folder
              </h3>
              <button
                type="button"
                onClick={() => setShowNewFolderModal(false)}
                aria-label="Close modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div>
              <label htmlFor="folder-name-input" className="mb-1 block text-xs font-medium text-slate-700">
                Folder Name
              </label>
              <input
                id="folder-name-input"
                type="text"
                autoFocus
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="e.g., Architecture Reviews"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="folder-desc-input" className="mb-1 block text-xs font-medium text-slate-700">
                Description (optional)
              </label>
              <textarea
                id="folder-desc-input"
                rows={2}
                value={newFolderDesc}
                onChange={(e) => setNewFolderDesc(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>
            {folderError && <p className="text-xs text-rose-600">{folderError}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewFolderModal(false)}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
              >
                Create Folder
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Preview Modal */}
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
                aria-label="Close preview"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <FilePreview file={previewFile} onDownload={handleDownload} actorId={actorId} />
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delete file"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Delete Document</h3>
            <p className="text-xs text-slate-600">
              Are you sure you want to delete <span className="font-semibold text-slate-900">{deleteTarget.name}</span>? It will be removed from active document lists.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-rose-700 cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
