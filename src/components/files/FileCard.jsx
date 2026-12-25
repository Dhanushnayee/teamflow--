import { Link } from 'react-router-dom';
import { Download, Eye, MessageSquare, Share2, Users } from 'lucide-react';
import {
  FILE_PERMISSION_STYLE,
  formatBytes,
} from '../../utils/fileHelpers.js';
import { formatRelativeTimestamp } from '../../utils/organizationHelpers.js';
import FileTypeIcon from './FileTypeIcon.jsx';

export default function FileCard({
  file,
  onDownload,
  onPreview,
}) {
  const permClass =
    FILE_PERMISSION_STYLE[file.my_permission] || FILE_PERMISSION_STYLE.viewer;

  return (
    <article className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-blue-300">
      <div className="flex items-start justify-between gap-2">
        <Link
          to={`/files/${file.id}`}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-100 bg-slate-50"
        >
          <FileTypeIcon extension={file.extension} className="h-5 w-5" />
        </Link>
        {file.my_permission && (
          <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${permClass}`}>
            {file.my_permission}
          </span>
        )}
      </div>

      <Link
        to={`/files/${file.id}`}
        className="mt-3 truncate text-sm font-semibold text-slate-900 hover:text-blue-700"
        title={file.name}
      >
        {file.name}
      </Link>
      <p className="mt-0.5 truncate text-[11px] text-slate-500">
        {file.extension?.toUpperCase()} · {formatBytes(file.size)} · v{file.current_version}
      </p>

      <div className="mt-2.5 flex-1 space-y-1 text-[11px] text-slate-500">
        <p className="truncate">
          By <span className="font-medium text-slate-700">{file.uploaded_by_name}</span>
        </p>
        {file.project_name && (
          <p className="truncate">
            Project: <span className="font-medium text-slate-700">{file.project_name}</span>
          </p>
        )}
        <p className="tabular-nums">{formatRelativeTimestamp(file.updated_at)}</p>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
        <div className="flex items-center gap-3 text-[11px] text-slate-400 tabular-nums">
          <span className="inline-flex items-center gap-1" title="Shared collaborators">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            {file.shared_count || 0}
          </span>
          <span className="inline-flex items-center gap-1" title="Comments">
            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
            {file.comment_count || 0}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {file.can_preview && onPreview && (
            <button
              type="button"
              onClick={() => onPreview(file)}
              aria-label={`Preview ${file.name}`}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700 cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <Link
            to={`/files/${file.id}/sharing`}
            aria-label={`Share ${file.name}`}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700"
          >
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={() => onDownload?.(file)}
            aria-label={`Download ${file.name}`}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}
