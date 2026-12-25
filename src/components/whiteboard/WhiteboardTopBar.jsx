import { memo, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  History,
  Maximize2,
  Minus,
  Plus,
  Redo2,
  RotateCcw,
  Share2,
  Undo2,
} from 'lucide-react';

function WhiteboardTopBar({
  board,
  myRole,
  saveStatus, // saved | saving | unsaved | offline | conflict
  connectionState, // connected | connecting | reconnecting | offline
  onlineUsers,
  zoom,
  canUndo,
  canRedo,
  onRename,
  onUndo,
  onRedo,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onFitScreen,
  onOpenShare,
  onOpenHistory,
  onExport,
}) {
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(board?.title || '');
  const [exportOpen, setExportOpen] = useState(false);
  const exportRef = useRef(null);

  useEffect(() => {
    setDraftTitle(board?.title || '');
  }, [board?.title]);

  useEffect(() => {
    if (!exportOpen) return undefined;
    const onOutside = (e) => {
      if (exportRef.current && !exportRef.current.contains(e.target)) {
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [exportOpen]);

  const readOnly = myRole === 'viewer';

  const commitTitle = () => {
    setEditingTitle(false);
    const cleaned = draftTitle.trim();
    if (cleaned.length >= 2 && cleaned !== board?.title) {
      onRename(cleaned);
    } else {
      setDraftTitle(board?.title || '');
    }
  };

  const saveLabel = {
    saved: 'Saved',
    saving: 'Saving...',
    unsaved: 'Unsaved',
    offline: 'Offline copy',
    conflict: 'Synced latest',
  }[saveStatus] || 'Saved';

  return (
    <header className="z-20 flex h-13 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-3 sm:px-4">
      {/* Left: Back + Title + Save state */}
      <div className="flex min-w-0 items-center gap-2.5">
        <Link
          to="/whiteboards"
          aria-label="Back to boards"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </Link>

        {editingTitle && !readOnly ? (
          <input
            type="text"
            autoFocus
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitTitle();
              if (e.key === 'Escape') {
                setDraftTitle(board?.title || '');
                setEditingTitle(false);
              }
            }}
            className="w-44 sm:w-64 rounded-md border border-blue-500 bg-white px-2 py-1 text-sm font-semibold text-slate-900 focus:outline-none"
          />
        ) : (
          <button
            type="button"
            disabled={readOnly}
            onClick={() => !readOnly && setEditingTitle(true)}
            title={readOnly ? board?.title : 'Click to rename board'}
            className="max-w-[160px] sm:max-w-[260px] truncate rounded px-1.5 py-0.5 text-left text-sm font-semibold text-slate-900 hover:bg-slate-100 disabled:hover:bg-transparent cursor-pointer disabled:cursor-default"
          >
            {board?.title || 'Untitled Board'}
          </button>
        )}

        <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-500 whitespace-nowrap shrink-0">
          <span>{saveLabel}</span>
          {readOnly ? (
            <>
              <span aria-hidden="true">·</span>
              <span>View only</span>
            </>
          ) : null}
          {connectionState === 'reconnecting' || connectionState === 'offline' ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-amber-700">Reconnecting</span>
            </>
          ) : null}
        </div>
      </div>

      {/* Center: Undo/Redo & Zoom */}
      <div className="hidden sm:flex items-center gap-1">
        <button
          type="button"
          disabled={!canUndo || readOnly}
          onClick={onUndo}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
        >
          <Undo2 className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          disabled={!canRedo || readOnly}
          onClick={onRedo}
          title="Redo (Ctrl+Shift+Z)"
          aria-label="Redo"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
        >
          <Redo2 className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="mx-1.5 h-5 w-px bg-slate-200" aria-hidden="true" />

        <button
          type="button"
          onClick={onZoomOut}
          title="Zoom out (-)"
          aria-label="Zoom out"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
        >
          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onResetZoom}
          title="Reset zoom to 100%"
          className="min-w-[50px] rounded-lg px-2 py-1 text-center font-mono text-xs font-medium text-slate-700 tabular-nums hover:bg-slate-100 cursor-pointer whitespace-nowrap shrink-0"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={onZoomIn}
          title="Zoom in (+)"
          aria-label="Zoom in"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onFitScreen}
          title="Fit content to screen (Shift+1)"
          aria-label="Fit to screen"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
        >
          <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onResetZoom}
          title="Reset view (0)"
          aria-label="Reset view"
          className="hidden lg:flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Right: Presence + History + Export + Share */}
      <div className="flex items-center gap-2 shrink-0">
        {onlineUsers.length > 0 ? (
          <div className="hidden lg:flex items-center -space-x-1.5 mr-1" title={`${onlineUsers.length} active on this board`}>
            {onlineUsers.slice(0, 4).map((u) => {
              const initials = String(u.name || '?')
                .split(/\s+/)
                .map((p) => p[0])
                .join('')
                .slice(0, 2)
                .toUpperCase();
              return (
                <span
                  key={u.id}
                  style={{ backgroundColor: u.color || '#2563eb' }}
                  title={`${u.name} (${u.role})`}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-semibold text-white ring-2 ring-white"
                >
                  {initials}
                </span>
              );
            })}
            {onlineUsers.length > 4 ? (
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-700 ring-2 ring-white">
                +{onlineUsers.length - 4}
              </span>
            ) : null}
          </div>
        ) : null}

        <button
          type="button"
          onClick={onOpenHistory}
          title="Version history"
          aria-label="Version history"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
        >
          <History className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="relative" ref={exportRef}>
          <button
            type="button"
            onClick={() => setExportOpen((p) => !p)}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Export</span>
          </button>
          {exportOpen ? (
            <div
              role="menu"
              aria-label="Export options"
              className="absolute right-0 top-10 z-30 w-44 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
            >
              {[
                { fmt: 'png', label: 'Export as PNG' },
                { fmt: 'svg', label: 'Export as SVG' },
                { fmt: 'pdf', label: 'Export as PDF' },
                { fmt: 'json', label: 'Export JSON data' },
              ].map((item) => (
                <button
                  key={item.fmt}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportOpen(false);
                    onExport(item.fmt);
                  }}
                  className="flex w-full items-center rounded-lg px-2.5 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <button
          type="button"
          onClick={onOpenShare}
          className="flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Share</span>
        </button>
      </div>
    </header>
  );
}

export default memo(WhiteboardTopBar);
