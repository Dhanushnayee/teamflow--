import { ArrowRight, Loader2 } from 'lucide-react';
import { CATEGORY_LABELS } from '../../utils/searchHelpers.js';
import SearchResultItem from './SearchResultItem.jsx';
import SearchSuggestions from './SearchSuggestions.jsx';

export default function SearchDropdown({
  query,
  loading,
  error,
  suggestions,
  recentSearches,
  flatItems,
  activeIndex,
  onSelectResult,
  onSelectRecent,
  onSelectCategory,
  onViewAll,
}) {
  const trimmed = query.trim();

  return (
    <div
      role="listbox"
      aria-label="Global search suggestions"
      className="absolute right-0 top-[calc(100%+6px)] z-40 w-[min(92vw,420px)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
    >
      {!trimmed ? (
        <SearchSuggestions
          recentSearches={recentSearches}
          onSelectRecent={onSelectRecent}
          onSelectCategory={onSelectCategory}
        />
      ) : loading ? (
        <div className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-blue-600" aria-hidden="true" />
          <span>Searching TeamFlow...</span>
        </div>
      ) : error ? (
        <div className="px-4 py-6 text-center text-xs text-rose-600">
          {error}
        </div>
      ) : flatItems.length === 0 ? (
        <div className="px-4 py-6 text-center">
          <p className="text-sm font-medium text-slate-800">No results for “{trimmed}”</p>
          <p className="mt-1 text-xs text-slate-500">
            Press Enter to run a full search across all modules.
          </p>
        </div>
      ) : (
        <div className="max-h-96 overflow-y-auto py-1.5">
          {Object.entries(suggestions || {}).map(([category, items]) => {
            if (!items || items.length === 0) return null;
            return (
              <div key={category} className="mb-1">
                <p className="px-3.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  {CATEGORY_LABELS[category] || category}
                </p>
                {items.map((item) => {
                  const idx = flatItems.findIndex(
                    (f) => f.type === item.type && String(f.id) === String(item.id)
                  );
                  return (
                    <SearchResultItem
                      key={`${item.type}-${item.id}`}
                      item={item}
                      query={trimmed}
                      compact
                      isActive={idx === activeIndex}
                      onSelect={onSelectResult}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>
      )}

      {trimmed ? (
        <button
          type="button"
          onClick={onViewAll}
          className="flex w-full items-center justify-between border-t border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-50 cursor-pointer"
        >
          <span>View all results for “{trimmed}”</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
