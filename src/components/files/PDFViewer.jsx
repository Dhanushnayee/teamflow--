import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, ZoomIn, ZoomOut } from 'lucide-react';
import { fetchFileBlob } from '../../services/fileService.js';

export default function PDFViewer({ file, onDownload, actorId }) {
  const [objectUrl, setObjectUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);

  useEffect(() => {
    const controller = new AbortController();
    let activeUrl = '';
    setLoading(true);
    setError('');
    setPage(1);
    setZoom(100);

    fetchFileBlob(file.id, { inline: true, signal: controller.signal, actorId })
      .then((blob) => {
        const pdfBlob =
          blob.type === 'application/pdf'
            ? blob
            : new Blob([blob], { type: 'application/pdf' });
        activeUrl = URL.createObjectURL(pdfBlob);
        setObjectUrl(activeUrl);
        setLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err?.response?.data?.message || 'Unable to load PDF preview.');
        setLoading(false);
      });

    return () => {
      controller.abort();
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [file.id, file.current_version, actorId]);

  const viewerSrc = objectUrl ? `${objectUrl}#page=${page}&zoom=${zoom}` : '';

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              aria-label="Previous page"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="px-2 text-xs font-medium text-slate-700 tabular-nums">
              Page {page}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => p + 1)}
              aria-label="Next page"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="h-4 w-px bg-slate-200" aria-hidden="true" />

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(50, z - 25))}
              aria-label="Zoom out PDF"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <ZoomOut className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="w-12 text-center text-xs font-medium text-slate-700 tabular-nums">
              {zoom}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(200, z + 25))}
              aria-label="Zoom in PDF"
              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <ZoomIn className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {onDownload && (
          <button
            type="button"
            onClick={() => onDownload(file)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download PDF
          </button>
        )}
      </div>

      <div className="bg-slate-100/70">
        {loading && (
          <div className="flex min-h-[420px] items-center justify-center">
            <p className="text-xs text-slate-500">Loading PDF viewer...</p>
          </div>
        )}
        {!loading && error && (
          <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="text-xs font-medium text-rose-600">{error}</p>
            {onDownload && (
              <button
                type="button"
                onClick={() => onDownload(file)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download to View
              </button>
            )}
          </div>
        )}
        {!loading && !error && viewerSrc && (
          <iframe
            key={viewerSrc}
            src={viewerSrc}
            title={`PDF preview of ${file.name}`}
            className="h-[560px] w-full border-0 bg-white"
          />
        )}
      </div>
      <p className="border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-500">
        Rendered using your browser&apos;s built-in PDF viewer. If your browser does not display embedded PDFs, use Download PDF above.
      </p>
    </div>
  );
}
