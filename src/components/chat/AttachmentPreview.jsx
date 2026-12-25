import { Download, FileText, Image as ImageIcon, X } from 'lucide-react';
import { formatFileSize } from '../../utils/chatHelpers.js';

export default function AttachmentPreview({
  attachment = null,
  localFile = null,
  previewUrl = '',
  progress = null,
  onRemove = null,
  compact = false,
}) {
  if (localFile) {
    const isImg = String(localFile.type || '').startsWith('image/');
    return (
      <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
        {isImg && previewUrl ? (
          <img
            src={previewUrl}
            alt={localFile.name}
            className="h-10 w-10 shrink-0 rounded object-cover"
          />
        ) : (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-blue-50 text-blue-600">
            {isImg ? (
              <ImageIcon className="h-4 w-4" aria-hidden="true" />
            ) : (
              <FileText className="h-4 w-4" aria-hidden="true" />
            )}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-medium text-slate-900">{localFile.name}</p>
          <p className="text-[11px] tabular-nums text-slate-500">
            {formatFileSize(localFile.size)}
            {progress != null && progress > 0 && progress < 100
              ? ` · Uploading ${progress}%`
              : ''}
          </p>
          {progress != null && progress > 0 && progress < 100 ? (
            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full bg-blue-600 transition-[width] duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
          ) : null}
        </div>
        {onRemove ? (
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${localFile.name}`}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    );
  }

  if (!attachment) return null;
  const isImage = String(attachment.mime_type || '').startsWith('image/');
  const downloadHref = attachment.download_url || `/api/chat/attachments/${attachment.id}/`;

  if (isImage && !compact) {
    return (
      <div className="mt-2 overflow-hidden rounded-lg border border-slate-200 bg-white max-w-xs">
        <a href={downloadHref} target="_blank" rel="noreferrer" className="block">
          <img
            src={downloadHref}
            alt={attachment.original_filename}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="max-h-56 w-full object-cover aspect-video"
          />
        </a>
        <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-2.5 py-1.5 text-xs">
          <span className="truncate text-slate-700">{attachment.original_filename}</span>
          <a
            href={downloadHref}
            download={attachment.original_filename}
            className="inline-flex shrink-0 items-center gap-1 font-medium text-blue-600 hover:text-blue-700"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    );
  }

  return (
    <a
      href={downloadHref}
      download={attachment.original_filename}
      className="mt-1.5 flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/40"
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-slate-100 text-slate-600">
        {isImage ? (
          <ImageIcon className="h-4 w-4" aria-hidden="true" />
        ) : (
          <FileText className="h-4 w-4" aria-hidden="true" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium text-slate-900">
          {attachment.original_filename}
        </p>
        <p className="text-[11px] tabular-nums text-slate-500">
          {formatFileSize(attachment.file_size)}
        </p>
      </div>
      <Download className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
    </a>
  );
}
