import { useRef, useState } from 'react';
import { UploadCloud } from 'lucide-react';
import {
  ALLOWED_DOC_ACCEPT,
  MAX_DOC_BYTES,
  validateDocumentFileClient,
} from '../../utils/fileHelpers.js';
import UploadProgress from './UploadProgress.jsx';

export default function FileUploadDropzone({
  onUploadFile,
  disabled = false,
  compact = false,
  maxBytes = MAX_DOC_BYTES,
}) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [uploads, setUploads] = useState([]);

  async function processFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0 || disabled) return;

    for (const file of files) {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const validationErr = validateDocumentFileClient(file, maxBytes);
      if (validationErr) {
        setUploads((prev) => [
          { id, filename: file.name, progress: 0, status: 'error', error: validationErr },
          ...prev.slice(0, 4),
        ]);
        continue;
      }

      setUploads((prev) => [
        { id, filename: file.name, progress: 5, status: 'uploading', error: '' },
        ...prev.slice(0, 4),
      ]);

      try {
        await onUploadFile?.(file, (pct) => {
          setUploads((prev) =>
            prev.map((u) => (u.id === id ? { ...u, progress: pct } : u))
          );
        });
        setUploads((prev) =>
          prev.map((u) =>
            u.id === id ? { ...u, progress: 100, status: 'done' } : u
          )
        );
      } catch (err) {
        const message =
          err?.response?.data?.message || err?.message || 'Upload failed.';
        setUploads((prev) =>
          prev.map((u) =>
            u.id === id ? { ...u, status: 'error', error: message } : u
          )
        );
      }
    }
  }

  return (
    <div className="space-y-2.5">
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={(e) => {
          if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          processFiles(e.dataTransfer?.files);
        }}
        className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed text-center transition-colors cursor-pointer ${
          compact ? 'px-4 py-4' : 'px-6 py-7'
        } ${
          dragging
            ? 'border-blue-500 bg-blue-50/70'
            : 'border-slate-300 bg-slate-50/60 hover:border-blue-400 hover:bg-blue-50/30'
        } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple={!compact}
          accept={ALLOWED_DOC_ACCEPT}
          onChange={(e) => {
            processFiles(e.target.files);
            e.target.value = '';
          }}
          className="sr-only"
          aria-label="Choose files to upload"
        />
        <UploadCloud className="h-6 w-6 text-blue-600" aria-hidden="true" />
        <p className="mt-2 text-xs font-semibold text-slate-800">
          Drop files here or <span className="text-blue-600 underline">browse</span>
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          PDF, Office (DOC/DOCX/XLS/XLSX/PPT/PPTX), CSV, TXT, PNG, JPG, WEBP, ZIP · Max {(maxBytes / (1024 * 1024)).toFixed(0)} MB
        </p>
      </div>

      {uploads.length > 0 && (
        <div className="space-y-1.5">
          {uploads.map((item) => (
            <UploadProgress
              key={item.id}
              filename={item.filename}
              progress={item.progress}
              status={item.status}
              error={item.error}
            />
          ))}
        </div>
      )}
    </div>
  );
}
