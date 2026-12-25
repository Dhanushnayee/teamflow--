import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bookmark, Loader2 } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { searchService } from '../../services/searchService.js';
import SearchSubNav from '../../components/search/SearchSubNav.jsx';
import SavedSearchCard from '../../components/search/SavedSearchCard.jsx';
import SearchHistoryList from '../../components/search/SearchHistoryList.jsx';
import SearchResultsPage from './SearchResultsPage.jsx';

export default function SavedSearchesPage() {
  const navigate = useNavigate();
  const { activeOrg } = useOrganization();

  const [saved, setSaved] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [renaming, setRenaming] = useState(null);
  const [renameText, setRenameText] = useState('');

  const [runResult, setRunResult] = useState(null);

  const loadAll = useCallback(async () => {
    if (!activeOrg?.id) return;
    setLoading(true);
    setError('');
    try {
      const [sRes, hRes] = await Promise.all([
        searchService.listSavedSearches({ organization: activeOrg.id }),
        searchService.listHistory({ organization: activeOrg.id }),
      ]);
      setSaved(sRes.results || []);
      setHistory(hRes.results || []);
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to load saved searches.');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleRun = async (item) => {
    try {
      const res = await searchService.runSavedSearch(item.id);
      setRunResult(res);
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not run saved search.');
    }
  };

  const handleRenameSubmit = async (e) => {
    e.preventDefault();
    if (!renaming || !renameText.trim()) return;
    try {
      const updated = await searchService.updateSavedSearch(renaming.id, {
        name: renameText.trim(),
      });
      setSaved((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setRenaming(null);
      setRenameText('');
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not rename saved search.');
    }
  };

  const handleToggleShare = async (item) => {
    try {
      const updated = await searchService.updateSavedSearch(item.id, {
        is_shared: !item.is_shared,
      });
      setSaved((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not update sharing permissions.');
    }
  };

  const handleDelete = async (item) => {
    try {
      await searchService.deleteSavedSearch(item.id);
      setSaved((prev) => prev.filter((s) => s.id !== item.id));
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not delete saved search.');
    }
  };

  return (
    <div className="space-y-5 pb-10">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Saved Searches</h1>
        <p className="text-sm text-slate-500">
          Re-run personal and shared filter presets or review your private search history.
        </p>
      </div>

      <SearchSubNav />

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {renaming ? (
        <form
          onSubmit={handleRenameSubmit}
          className="flex flex-wrap items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/50 p-3"
        >
          <span className="text-xs font-medium text-slate-700">Rename:</span>
          <input
            type="text"
            value={renameText}
            onChange={(e) => setRenameText(e.target.value)}
            required
            className="h-9 min-w-[200px] flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm"
          />
          <button
            type="submit"
            className="h-9 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white cursor-pointer"
          >
            Update
          </button>
          <button
            type="button"
            onClick={() => setRenaming(null)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 cursor-pointer"
          >
            Cancel
          </button>
        </form>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-5">
          {loading ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-12 text-sm text-slate-500">
              <Loader2 className="h-5 w-5 animate-spin text-blue-600" aria-hidden="true" />
              <span>Loading saved searches...</span>
            </div>
          ) : saved.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
              <Bookmark className="h-7 w-7 text-slate-400" aria-hidden="true" />
              <p className="mt-2 font-display text-sm font-semibold text-slate-900">
                No saved searches yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Save any search or advanced filter preset to re-run it here with one click.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {saved.map((item) => (
                <SavedSearchCard
                  key={item.id}
                  item={item}
                  onRun={handleRun}
                  onRename={(s) => {
                    setRenaming(s);
                    setRenameText(s.name);
                  }}
                  onToggleShare={handleToggleShare}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          )}

          {runResult ? (
            <div className="space-y-3 rounded-xl border border-blue-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Results for “{runResult.saved_search?.name}”
                </h2>
                <button
                  type="button"
                  onClick={() => setRunResult(null)}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Close results
                </button>
              </div>
              <SearchResultsPage
                activeTab={runResult.saved_search?.search_type === 'all' ? 'all' : runResult.saved_search?.search_type}
                query={runResult.saved_search?.query || ''}
                groupedCategories={runResult.data?.categories || null}
                results={runResult.data?.results || []}
                totalCount={runResult.data?.count ?? runResult.data?.total_count ?? 0}
                onSelectResult={(it) => it?.url && navigate(it.url)}
              />
            </div>
          ) : null}
        </div>

        <SearchHistoryList
          items={history}
          onSelect={(item) =>
            navigate(`/search?q=${encodeURIComponent(item.query)}${item.search_type && item.search_type !== 'all' ? `&tab=${item.search_type}` : ''}`)
          }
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
  );
}
