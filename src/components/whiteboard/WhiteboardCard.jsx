import { memo, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, MoreVertical, Pencil, Star, Trash2 } from 'lucide-react';
import { VISIBILITY_LABELS } from '../../utils/whiteboardHelpers.js';

function svgToSafeDataUrl(svgString) {
  if (!svgString || typeof svgString !== 'string' || !svgString.trim().startsWith('<svg')) {
    return null;
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;
}

function WhiteboardCard({ board, onToggleFavorite, onRename, onDuplicate, onDelete }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(board.title);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    setDraft(board.title);
  }, [board.title]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [menuOpen]);

  const thumbUrl = svgToSafeDataUrl(board.thumbnail_svg);
  const isOwner = board.my_role === 'owner';
  const canEdit = board.my_role === 'owner' || board.my_role === 'editor';

  const commitRename = (e) => {
    e?.preventDefault();
    setRenaming(false);
    const cleaned = draft.trim();
    if (cleaned.length >= 2 && cleaned !== board.title) {
      onRename(board.id, cleaned);
    } else {
      setDraft(board.title);
    }
  };

  return (
    <article className="group flex flex-col rounded-xl border border-slate-200 bg-white transition-shadow hover:shadow-md">
      <Link
        to={`/whiteboards/${board.id}`}
        className="relative block aspect-[16/10] w-full overflow-hidden rounded-t-xl border-b border-slate-100 bg-slate-50"
      >
        {thumbUrl ? (
          <img
            src={thumbUrl}
            alt={`Preview of ${board.title}`}
            loading="lazy"
            className="h-full w-full object-contain p-2 transition-transform duration-200 group-hover:scale-[1.02]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-slate-50 text-xs text-slate-400">
            Blank canvas
          </div>
        )}
      </Link>

      <div className="flex flex-1 flex-col gap-2 p-3.5">
        <div className="flex items-start justify-between gap-2">
          {renaming ? (
            <form onSubmit={commitRename} className="flex-1">
              <input
                type="text"
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setDraft(board.title);
                    setRenaming(false);
                  }
                }}
                className="w-full rounded border border-blue-500 px-2 py-0.5 text-sm font-semibold text-slate-900 focus:outline-none"
              />
            </form>
          ) : (
            <Link
              to={`/whiteboards/${board.id}`}
              className="truncate text-sm font-semibold text-slate-900 hover:text-blue-600"
            >
              {board.title}
            </Link>
          )}

          <div className="flex shrink-0 items-center gap-0.5" ref={menuRef}>
            <button
              type="button"
              onClick={() => onToggleFavorite(board.id)}
              aria-label={board.is_favorite ? 'Remove from favorites' : 'Add to favorites'}
              className={`rounded-md p-1 transition-colors cursor-pointer ${
                board.is_favorite
                  ? 'text-amber-500 hover:bg-amber-50'
                  : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
              }`}
            >
              <Star className={`h-4 w-4 ${board.is_favorite ? 'fill-amber-400' : ''}`} />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((p) => !p)}
                aria-label={`More actions for ${board.title}`}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <MoreVertical className="h-4 w-4" />
              </button>
              {menuOpen ? (
                <div
                  role="menu"
                  className="absolute right-0 top-8 z-20 w-40 rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
                >
                  {canEdit ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        setRenaming(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" /> Rename
                    </button>
                  ) : null}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onDuplicate(board.id);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" /> Duplicate
                  </button>
                  {isOwner ? (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        setConfirmDelete(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-rose-700 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        <div className="mt-auto flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
          <span>{VISIBILITY_LABELS[board.visibility] || board.visibility}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">{board.object_count ?? 0} objects</span>
          {board.project_name ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-[120px]">{board.project_name}</span>
            </>
          ) : board.team_name ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-[120px]">{board.team_name}</span>
            </>
          ) : null}
        </div>
        <p className="text-[11px] text-slate-400">
          Updated {new Date(board.updated_at).toLocaleDateString()} · {board.owner_name}
        </p>

        {confirmDelete ? (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs">
            <span className="text-rose-800">Delete board?</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded px-2 py-0.5 text-slate-600 hover:bg-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDelete(false);
                  onDelete(board.id);
                }}
                className="rounded bg-rose-600 px-2 py-0.5 font-medium text-white hover:bg-rose-700 cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </article>
  );
}

export default memo(WhiteboardCard);
