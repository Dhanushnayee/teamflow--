import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Bookmark, Search, X } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { searchService } from '../../services/searchService.js';
import { SORT_OPTIONS_BY_CATEGORY } from '../../utils/searchHelpers.js';
import SearchCategoryTabs from '../../components/search/SearchCategoryTabs.jsx';
import SearchHistoryList from '../../components/search/SearchHistoryList.jsx';
import SearchSubNav from '../../components/search/SearchSubNav.jsx';
import SearchResultsPage from './SearchResultsPage.jsx';

export default function GlobalSearchPage() {
  const navigate = useNavigate();
  const { activeOrg } = useOrganization();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialQ = searchParams.get('q') || '';
  const initialTab = searchParams.get('tab') || 'all';

  const [inputValue, setInputValue] = useState(initialQ);
  const [activeTab, setActiveTab] = useState(initialTab);
  const [sortBy, setSortBy] = useState('relevance');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [grouped, setGrouped] = useState(null);
  const [categoryResults, setCategoryResults] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [tabCounts, setTabCounts] = useState({});
  const [history, setHistory] = useState([]);

  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [saveFeedback, setSaveFeedback] = useState('');

  const query = searchParams.get('q') || '';

  useEffect(() => {
    setInputValue(query);
  }, [query]);

  useEffect(() => {
    const t = searchParams.get('tab') || 'all';
    setActiveTab(t);
  }, [searchParams]);

  const loadHistory = useCallback(async () => {
    if (!activeOrg?.id) return;
    try {
      const res = await searchService.listHistory({ organization: activeOrg.id });
      setHistory(res.results || []);
    } catch {
      // Keep previous history
    }
  }, [activeOrg?.id]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (!activeOrg?.id) return;
    let cancelled = false;

    const run = async () => {
      setLoading(true);
      setError('');
      try {
        if (activeTab === 'all') {
          const data = await searchService.searchAll({
            organization: activeOrg.id,
            q: query,
          });
          if (cancelled) return;
          setGrouped(data.categories || {});
          setTotalCount(data.total_count || 0);
          const nextCounts = { total: data.total_count || 0 };
          for (const [k, sec] of Object.entries(data.categories || {})) {
            nextCounts[k] = sec.count || 0;
          }
          setTabCounts(nextCounts);
        } else {
          const data = await searchService.searchCategory(activeTab, {
            organization: activeOrg.id,
            q: query,
            sort_by: sortBy,
            page,
            page_size: 20,
          });
          if (cancelled) return;
          setGrouped(null);
          setCategoryResults(data.results || []);
          setTotalCount(data.count || 0);
          setTabCounts((prev) => ({ ...prev, [activeTab]: data.count || 0 }));
        }
        loadHistory();
      } catch (err) {
        if (!cancelled) {
          setError(err?.response?.data?.message || 'Search request failed. Please try again.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [activeOrg?.id, query, activeTab, sortBy, page, loadHistory]);

  const handleSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    const next = new URLSearchParams(searchParams);
    const trimmed = inputValue.trim();
    if (trimmed) next.set('q', trimmed);
    else next.delete('q');
    setSearchParams(next);
  };

  const handleTabChange = (tab) => {
    setPage(1);
    setSortBy('relevance');
    const next = new URLSearchParams(searchParams);
    if (tab === 'all') next.delete('tab');
    else next.set('tab', tab);
    setSearchParams(next);
  };

  const handleClearSearch = () => {
    setInputValue('');
    setPage(1);
    setSortBy('relevance');
    setSearchParams({});
  };

  const handleSaveSearch = async (e) => {
    e.preventDefault();
    if (!saveName.trim() || !activeOrg?.id) return;
    setSaveFeedback('');
    try {
      await searchService.createSavedSearch({
        organization: activeOrg.id,
        name: saveName.trim(),
        search_type: activeTab,
        query,
        filters: {},
        sort_by: sortBy,
        sort_order: 'desc',
      });
      setSaveName('');
      setSaveOpen(false);
      setSaveFeedback('Saved search created.');
    } catch (err) {
      setSaveFeedback(err?.response?.data?.message || 'Could not save search.');
    }
  };

  const sortOptions = SORT_OPTIONS_BY_CATEGORY[activeTab] || SORT_OPTIONS_BY_CATEGORY.all;

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Global Search</h1>
          <p className="text-sm text-slate-500">
            Search across projects, tasks, teams, employees, messages, meetings, and files.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSaveOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Save search</span>
        </button>
      </div>

      <SearchSubNav />

      <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Search by title, key, message text, filename, or member..."
            className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          {inputValue ? (
            <button
              type="button"
              onClick={handleClearSearch}
              aria-label="Clear search query"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
        <button
          type="submit"
          className="h-11 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer"
        >
          Search
        </button>
        {query ? (
          <button
            type="button"
            onClick={handleClearSearch}
            className="h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            Clear
          </button>
        ) : null}
      </form>

      {saveOpen ? (
        <form
          onSubmit={handleSaveSearch}
          className="flex flex-wrap items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/50 p-3"
        >
          <input
            type="text"
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            placeholder="Preset name (e.g. Launch docs)"
            required
            className="h-9 min-w-[200px] flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm"
          />
          <button
            type="submit"
            className="h-9 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => setSaveOpen(false)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 cursor-pointer"
          >
            Cancel
          </button>
        </form>
      ) : null}

      {saveFeedback ? (
        <p className="text-xs font-medium text-emerald-700">{saveFeedback}</p>
      ) : null}

      <SearchCategoryTabs
        activeTab={activeTab}
        counts={tabCounts}
        onChange={handleTabChange}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          {loading
            ? 'Searching...'
            : `${totalCount} result${totalCount === 1 ? '' : 's'}${query ? ` for “${query}”` : ''}`}
        </span>
        {activeTab !== 'all' && sortOptions.length > 1 ? (
          <label className="inline-flex items-center gap-2">
            <span>Sort by</span>
            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value);
                setPage(1);
              }}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800"
            >
              {sortOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <SearchResultsPage
          activeTab={activeTab}
          query={query}
          loading={loading}
          error={error}
          groupedCategories={grouped}
          results={categoryResults}
          totalCount={totalCount}
          page={page}
          pageSize={20}
          onPageChange={setPage}
          onSelectResult={(item) => item?.url && navigate(item.url)}
          onSelectCategory={handleTabChange}
          onClear={handleClearSearch}
        />

        <div className="space-y-4">
          <SearchHistoryList
            items={history}
            onSelect={(item) => {
              const next = new URLSearchParams();
              next.set('q', item.query);
              if (item.search_type && item.search_type !== 'all') {
                next.set('tab', item.search_type);
              }
              setSearchParams(next);
            }}
            onDelete={async (item) => {
              try {
                await searchService.deleteHistoryItem(item.id);
                setHistory((prev) => prev.filter((h) => h.id !== item.id));
              } catch {
                // ignore
              }
            }}
            onClearAll={async () => {
              try {
                await searchService.clearHistory({ organization: activeOrg?.id });
                setHistory([]);
              } catch {
                // ignore
              }
            }}
          />
        </div>
      </div>
    </div>
  );
}
