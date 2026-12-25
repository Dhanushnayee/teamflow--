import { Loader2 } from 'lucide-react';
import { CATEGORY_LABELS } from '../../utils/searchHelpers.js';
import SearchResultItem from '../../components/search/SearchResultItem.jsx';
import SearchEmptyState from '../../components/search/SearchEmptyState.jsx';

export default function SearchResultsPage({
  activeTab = 'all',
  query = '',
  loading = false,
  error = '',
  groupedCategories = null,
  results = [],
  totalCount = 0,
  page = 1,
  pageSize = 20,
  onPageChange,
  onSelectResult,
  onSelectCategory,
  onClear,
}) {
  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-14 text-sm text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin text-blue-600" aria-hidden="true" />
        <span>Loading search results...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 px-5 py-6 text-sm text-rose-700">
        {error}
      </div>
    );
  }

  if (activeTab === 'all' && groupedCategories) {
    const entries = Object.entries(groupedCategories).filter(([, sec]) => sec && sec.count > 0);
    if (entries.length === 0) {
      return <SearchEmptyState onClear={onClear} clearLabel="Clear search" />;
    }
    return (
      <div className="space-y-6">
        {entries.map(([key, sec]) => (
          <section key={key} className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                {CATEGORY_LABELS[key] || key}{' '}
                <span className="ml-1 text-xs font-medium text-slate-500">({sec.count})</span>
              </h2>
              {onSelectCategory &&
              ['projects', 'tasks', 'teams', 'employees', 'messages', 'meetings', 'files'].includes(key) &&
              sec.count > sec.results.length ? (
                <button
                  type="button"
                  onClick={() => onSelectCategory(key)}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  See all {sec.count}
                </button>
              ) : null}
            </div>
            <div className="space-y-2">
              {sec.results.map((item) => (
                <SearchResultItem
                  key={`${key}-${item.id}`}
                  item={item}
                  query={query}
                  onSelect={onSelectResult}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    );
  }

  if (!results || results.length === 0) {
    return <SearchEmptyState onClear={onClear} />;
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {results.map((item) => (
          <SearchResultItem
            key={`${item.type}-${item.id}`}
            item={item}
            query={query}
            onSelect={onSelectResult}
          />
        ))}
      </div>

      {totalPages > 1 ? (
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
          <span>
            Page {page} of {totalPages} · {totalCount} result{totalCount === 1 ? '' : 's'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange?.(page - 1)}
              className="rounded-lg border border-slate-200 px-3 py-1 font-medium hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange?.(page + 1)}
              className="rounded-lg border border-slate-200 px-3 py-1 font-medium hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
