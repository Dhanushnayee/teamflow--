import { useEffect, useState } from 'react';
import { Download, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { fetchFileBlob } from '../../services/fileService.js';

export default function ImageViewer({ file, onDownload, actorId }) {
  const [objectUrl, setObjectUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const controller = new AbortController();
    let activeUrl = '';
    setLoading(true);
    setError('');
    setZoom(1);

    fetchFileBlob(file.id, { inline: true, signal: controller.signal, actorId })
      .then((blob) => {
        activeUrl = URL.createObjectURL(blob);
        setObjectUrl(activeUrl);
        setLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err?.response?.data?.message || 'Unable to load image preview.');
        setLoading(false);
      });

    return () => {
      controller.abort();
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [file.id, file.current_version, actorId]);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.25).toFixed(2))))}
            aria-label="Zoom out"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <ZoomOut className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="w-12 text-center text-xs font-medium text-slate-700 tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
            aria-label="Zoom in"
            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <ZoomIn className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            aria-label="Fit to screen"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            Fit
          </button>
        </div>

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

      <div className="flex min-h-[320px] max-h-[65vh] items-center justify-center overflow-auto bg-slate-100/70 p-6">
        {loading && <p className="text-xs text-slate-500">Loading image preview...</p>}
        {!loading && error && (
          <div className="text-center">
            <p className="text-xs font-medium text-rose-600">{error}</p>
          </div>
        )}
        {!loading && !error && objectUrl && (
          <img
            src={objectUrl}
            alt={file.name}
            style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
            className="max-w-full rounded-lg border border-slate-200 bg-white object-contain shadow-sm transition-transform"
          />
        )}
      </div>
    </div>
  );
}
