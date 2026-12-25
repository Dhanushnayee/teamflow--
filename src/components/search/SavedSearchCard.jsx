import { Bookmark, Edit2, Play, Share2, Trash2 } from 'lucide-react';
import { CATEGORY_LABELS, formatShortTimestamp } from '../../utils/searchHelpers.js';

export default function SavedSearchCard({
  item,
  onRun,
  onRename,
  onToggleShare,
  onDelete,
}) {
  const filterCount = Object.keys(item.filters || {}).length;

  return (
    <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <div className="space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Bookmark className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
            <h3 className="truncate font-display text-sm font-semibold text-slate-900">
              {item.name}
            </h3>
          </div>
          {item.is_shared ? (
            <span className="shrink-0 rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
              Shared
            </span>
          ) : (
            <span className="shrink-0 rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
              Private
            </span>
          )}
        </div>
        <p className="text-xs text-slate-500">
          {CATEGORY_LABELS[item.search_type] || item.search_type}
          {item.query ? ` · “${item.query}”` : ''}
          {filterCount > 0 ? ` · ${filterCount} filter${filterCount > 1 ? 's' : ''}` : ''}
        </p>
        <p className="text-[11px] text-slate-400">
          By {item.owner_name || 'Member'} · Updated {formatShortTimestamp(item.updated_at)}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={() => onRun?.(item)}
          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
        >
          <Play className="h-3 w-3" aria-hidden="true" />
          <span>Run</span>
        </button>
        {item.is_owner ? (
          <>
            <button
              type="button"
              onClick={() => onRename?.(item)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Edit2 className="h-3 w-3" aria-hidden="true" />
              <span>Rename</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleShare?.(item)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Share2 className="h-3 w-3" aria-hidden="true" />
              <span>{item.is_shared ? 'Make private' : 'Share'}</span>
            </button>
            <button
              type="button"
              onClick={() => onDelete?.(item)}
              className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
              aria-label={`Delete ${item.name}`}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
