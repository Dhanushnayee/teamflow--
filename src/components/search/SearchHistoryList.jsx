import { Clock, Trash2, X } from 'lucide-react';
import { CATEGORY_LABELS, formatShortTimestamp } from '../../utils/searchHelpers.js';

export default function SearchHistoryList({
  items = [],
  onSelect,
  onDelete,
  onClearAll,
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <h3 className="font-display text-sm font-semibold text-slate-900">
          Recent Search History
        </h3>
        {items.length > 0 ? (
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear all</span>
          </button>
        ) : null}
      </div>

      {items.length === 0 ? (
        <p className="px-4 py-6 text-center text-xs text-slate-500">
          Your recent searches will appear here.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-2 px-4 py-2.5 hover:bg-slate-50">
              <button
                type="button"
                onClick={() => onSelect?.(item)}
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
              >
                <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <span className="truncate text-sm font-medium text-slate-800">{item.query}</span>
                <span className="hidden sm:inline shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500">
                  {CATEGORY_LABELS[item.search_type] || item.search_type}
                </span>
                <span className="ml-auto hidden sm:inline shrink-0 text-[11px] text-slate-400">
                  {formatShortTimestamp(item.searched_at)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onDelete?.(item)}
                aria-label={`Remove search "${item.query}"`}
                className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
