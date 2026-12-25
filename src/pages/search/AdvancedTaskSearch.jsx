import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bookmark } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { useAnalyticsRefs } from '../../hooks/useAnalyticsRefs.js';
import { searchService } from '../../services/searchService.js';
import { apiClient } from '../../services/api.js';
import SearchSubNav from '../../components/search/SearchSubNav.jsx';
import TaskAdvancedFilters from '../../components/search/TaskAdvancedFilters.jsx';
import SearchResultsPage from './SearchResultsPage.jsx';

export default function AdvancedTaskSearch() {
  const navigate = useNavigate();
  const { activeOrg } = useOrganization();
  const { projects, teams, employees } = useAnalyticsRefs(activeOrg?.id);

  const [query, setQuery] = useState('');
  const [draftFilters, setDraftFilters] = useState({});
  const [appliedFilters, setAppliedFilters] = useState({});
  const [sortBy, setSortBy] = useState('relevance');
  const [tags, setTags] = useState([]);
  const [page, setPage] = useState(1);

  const [results, setResults] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [saveOpen, setSaveOpen] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [sharePreset, setSharePreset] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    if (!activeOrg?.id) return;
    apiClient
      .get('/tasks/tags/', { params: { organization: activeOrg.id } })
      .then((res) => setTags(res.data?.results || []))
      .catch(() => setTags([]));
  }, [activeOrg?.id]);

  const runSearch = useCallback(async () => {
    if (!activeOrg?.id) return;
    setLoading(true);
    setError('');
    try {
      const data = await searchService.advancedTasks({
        organization: activeOrg.id,
        q: query.trim(),
        ...appliedFilters,
        sort_by: sortBy,
        page,
        page_size: 20,
      });
      setResults(data.results || []);
      setTotalCount(data.count || 0);
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to run task search.');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, query, appliedFilters, sortBy, page]);

  useEffect(() => {
    runSearch();
  }, [runSearch]);

  const handleApply = () => {
    setPage(1);
    setAppliedFilters({ ...draftFilters });
  };

  const handleRemove = (key) => {
    const next = { ...draftFilters };
    delete next[key];
    setDraftFilters(next);
    setAppliedFilters(next);
    setPage(1);
  };

  const handleClear = () => {
    setQuery('');
    setDraftFilters({});
    setAppliedFilters({});
    setPage(1);
  };

  const handleSavePreset = async (e) => {
    e.preventDefault();
    if (!presetName.trim() || !activeOrg?.id) return;
    setFeedback('');
    try {
      await searchService.createSavedSearch({
        organization: activeOrg.id,
        name: presetName.trim(),
        search_type: 'tasks',
        query: query.trim(),
        filters: appliedFilters,
        sort_by: sortBy,
        sort_order: 'desc',
        is_shared: sharePreset,
      });
      setPresetName('');
      setSharePreset(false);
      setSaveOpen(false);
      setFeedback('Task filter preset saved.');
    } catch (err) {
      setFeedback(err?.response?.data?.message || 'Could not save filter preset.');
    }
  };

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Advanced Task Search</h1>
          <p className="text-sm text-slate-500">
            Combine project, assignee, creator, status, priority, date, overdue, and tag filters.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSaveOpen((p) => !p)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Save preset</span>
        </button>
      </div>

      <SearchSubNav />

      <div className="flex flex-wrap gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Keyword (title, key, description)..."
          className="h-10 min-w-[220px] flex-1 rounded-lg border border-slate-200 bg-white px-3.5 text-sm"
        />
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800"
        >
          <option value="relevance">Sort: Recent</option>
          <option value="due_date">Sort: Due date</option>
          <option value="priority">Sort: Priority</option>
          <option value="status">Sort: Status</option>
          <option value="title">Sort: Title</option>
          <option value="created_at">Sort: Created date</option>
        </select>
      </div>

      <TaskAdvancedFilters
        filters={draftFilters}
        onChange={setDraftFilters}
        onRemove={handleRemove}
        onClear={handleClear}
        onApply={handleApply}
        projects={projects}
        teams={teams}
        employees={employees}
        tags={tags}
      />

      {saveOpen ? (
        <form
          onSubmit={handleSavePreset}
          className="flex flex-wrap items-center gap-3 rounded-xl border border-blue-200 bg-blue-50/50 p-3"
        >
          <input
            type="text"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="Preset name (e.g. Overdue high priority)"
            required
            className="h-9 min-w-[200px] flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm"
          />
          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={sharePreset}
              onChange={(e) => setSharePreset(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            <span>Share with organization (if authorized)</span>
          </label>
          <button
            type="submit"
            className="h-9 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
          >
            Save
          </button>
        </form>
      ) : null}

      {feedback ? <p className="text-xs font-medium text-emerald-700">{feedback}</p> : null}

      <p className="text-xs text-slate-500">
        {loading ? 'Filtering tasks...' : `${totalCount} task${totalCount === 1 ? '' : 's'} matched`}
      </p>

      <SearchResultsPage
        activeTab="tasks"
        query={query}
        loading={loading}
        error={error}
        results={results}
        totalCount={totalCount}
        page={page}
        pageSize={20}
        onPageChange={setPage}
        onSelectResult={(item) => item?.url && navigate(item.url)}
        onClear={handleClear}
      />
    </div>
  );
}
