import { Link } from 'react-router-dom';
import { Download, Eye, History, Share2, Trash2 } from 'lucide-react';
import {
  FILE_PERMISSION_STYLE,
  formatBytes,
} from '../../utils/fileHelpers.js';
import { formatRelativeTimestamp } from '../../utils/organizationHelpers.js';
import FileTypeIcon from './FileTypeIcon.jsx';

export default function FileTable({
  files = [],
  onDownload,
  onPreview,
  onDelete,
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full min-w-[720px] divide-y divide-slate-200 text-left text-xs">
        <thead className="bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-4 py-3">Name</th>
            <th className="px-3 py-3">Type</th>
            <th className="px-3 py-3">Size</th>
            <th className="px-3 py-3">Uploaded By</th>
            <th className="px-3 py-3">Modified</th>
            <th className="px-3 py-3">Access</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {files.map((file) => {
            const permClass =
              FILE_PERMISSION_STYLE[file.my_permission] ||
              FILE_PERMISSION_STYLE.viewer;
            return (
              <tr key={file.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-3">
                  <Link
                    to={`/files/${file.id}`}
                    className="flex items-center gap-2.5 min-w-0 group"
                  >
                    <FileTypeIcon extension={file.extension} className="h-4 w-4 shrink-0" />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900 group-hover:text-blue-700">
                        {file.name}
                      </p>
                      <p className="truncate text-[11px] text-slate-400">
                        v{file.current_version}
                        {file.project_name ? ` · ${file.project_name}` : ''}
                        {file.folder_name ? ` · /${file.folder_name}` : ''}
                      </p>
                    </div>
                  </Link>
                </td>
                <td className="px-3 py-3 font-mono uppercase text-slate-600">
                  {file.extension}
                </td>
                <td className="px-3 py-3 text-slate-600 tabular-nums">
                  {formatBytes(file.size)}
                </td>
                <td className="px-3 py-3 text-slate-700">
                  {file.uploaded_by_name}
                </td>
                <td className="px-3 py-3 text-slate-500 tabular-nums">
                  {formatRelativeTimestamp(file.updated_at)}
                </td>
                <td className="px-3 py-3">
                  {file.my_permission && (
                    <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${permClass}`}>
                      {file.my_permission}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    {file.can_preview && onPreview && (
                      <button
                        type="button"
                        onClick={() => onPreview(file)}
                        aria-label={`Preview ${file.name}`}
                        className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700 cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDownload?.(file)}
                      aria-label={`Download ${file.name}`}
                      className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <Link
                      to={`/files/${file.id}/versions`}
                      aria-label={`Versions of ${file.name}`}
                      className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                    >
                      <History className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                    <Link
                      to={`/files/${file.id}/sharing`}
                      aria-label={`Sharing settings for ${file.name}`}
                      className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
                    >
                      <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                    {file.my_permission === 'owner' && onDelete && (
                      <button
                        type="button"
                        onClick={() => onDelete(file)}
                        aria-label={`Delete ${file.name}`}
                        className="rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
