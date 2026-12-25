import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { fetchFileBlob } from '../../services/fileService.js';
import { formatBytes, getPreviewKind } from '../../utils/fileHelpers.js';
import FileTypeIcon from './FileTypeIcon.jsx';
import ImageViewer from './ImageViewer.jsx';
import PDFViewer from './PDFViewer.jsx';

function TextPreview({ file, onDownload, actorId }) {
  const [content, setContent] = useState('');
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');

    fetchFileBlob(file.id, { inline: true, signal: controller.signal, actorId })
      .then((blob) => blob.text())
      .then((text) => {
        const limit = 100_000;
        if (text.length > limit) {
          setContent(text.slice(0, limit));
          setTruncated(true);
        } else {
          setContent(text);
          setTruncated(false);
        }
        setLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err?.response?.data?.message || 'Unable to load text preview.');
        setLoading(false);
      });

    return () => controller.abort();
  }, [file.id, file.current_version, actorId]);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <span className="text-xs font-medium text-slate-700">
          Plain-text preview ({file.extension?.toUpperCase()})
        </span>
        {onDownload && (
          <button
            type="button"
            onClick={() => onDownload(file)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download
          </button>
        )}
      </div>

      <div className="max-h-[540px] overflow-auto p-4">
        {loading && <p className="text-xs text-slate-500">Loading document content...</p>}
        {!loading && error && <p className="text-xs font-medium text-rose-600">{error}</p>}
        {!loading && !error && (
          <>
            <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-800">
              {content}
            </pre>
            {truncated && (
              <p className="mt-3 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                Preview truncated at 100,000 characters. Download the file to view full contents.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function FilePreview({ file, onDownload, actorId }) {
  if (!file) return null;
  const kind = getPreviewKind(file.extension);

  if (kind === 'image') {
    return <ImageViewer file={file} onDownload={onDownload} actorId={actorId} />;
  }
  if (kind === 'pdf') {
    return <PDFViewer file={file} onDownload={onDownload} actorId={actorId} />;
  }
  if (kind === 'text') {
    return <TextPreview file={file} onDownload={onDownload} actorId={actorId} />;
  }

  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50">
        <FileTypeIcon extension={file.extension} className="h-7 w-7" />
      </div>
      <h3 className="mt-4 text-sm font-semibold text-slate-900">{file.original_filename || file.name}</h3>
      <p className="mt-1 text-xs text-slate-500">
        {file.extension?.toUpperCase()} · {formatBytes(file.size)} · Version {file.current_version}
      </p>
      <p className="mt-3 max-w-md text-xs text-slate-500">
        In-browser preview is not available for .{file.extension?.toUpperCase()} files. Download this file securely to open it in a compatible desktop application.
      </p>
      {onDownload && (
        <button
          type="button"
          onClick={() => onDownload(file)}
          className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Download File
        </button>
      )}
    </div>
  );
}
