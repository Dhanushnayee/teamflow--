import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bookmark } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { useAnalyticsRefs } from '../../hooks/useAnalyticsRefs.js';
import { searchService } from '../../services/searchService.js';
import SearchSubNav from '../../components/search/SearchSubNav.jsx';
import ProjectAdvancedFilters from '../../components/search/ProjectAdvancedFilters.jsx';
import SearchResultsPage from './SearchResultsPage.jsx';

export default function AdvancedProjectSearch() {
  const navigate = useNavigate();
  const { activeOrg } = useOrganization();
  const { teams, employees } = useAnalyticsRefs(activeOrg?.id);

  const [query, setQuery] = useState('');
  const [draftFilters, setDraftFilters] = useState({});
  const [appliedFilters, setAppliedFilters] = useState({});
  const [page, setPage] = useState(1);

  const [results, setResults] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [saveOpen, setSaveOpen] = useState(false);
  const [presetName, setPresetName] = useState('');
  const [feedback, setFeedback] = useState('');

  const runSearch = useCallback(async () => {
    if (!activeOrg?.id) return;
    setLoading(true);
    setError('');
    try {
      const data = await searchService.advancedProjects({
        organization: activeOrg.id,
        q: query.trim(),
        ...appliedFilters,
        page,
        page_size: 20,
      });
      setResults(data.results || []);
      setTotalCount(data.count || 0);
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to run project search.');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, query, appliedFilters, page]);

  useEffect(() => {
    runSearch();
  }, [runSearch]);

  const handleSavePreset = async (e) => {
    e.preventDefault();
    if (!presetName.trim() || !activeOrg?.id) return;
    setFeedback('');
    try {
      const { sort_by: sortBy = 'relevance', ...cleanFilters } = appliedFilters;
      await searchService.createSavedSearch({
        organization: activeOrg.id,
        name: presetName.trim(),
        search_type: 'projects',
        query: query.trim(),
        filters: cleanFilters,
        sort_by: sortBy,
        sort_order: 'desc',
      });
      setPresetName('');
      setSaveOpen(false);
      setFeedback('Project filter preset saved.');
    } catch (err) {
      setFeedback(err?.response?.data?.message || 'Could not save filter preset.');
    }
  };

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Advanced Project Search</h1>
          <p className="text-sm text-slate-500">
            Filter projects by status, priority, manager, team, timeline, completion progress, and health.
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

      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search project name, key, or description..."
        className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm"
      />

      <ProjectAdvancedFilters
        filters={draftFilters}
        onChange={setDraftFilters}
        onRemove={(key) => {
          const next = { ...draftFilters };
          delete next[key];
          setDraftFilters(next);
          setAppliedFilters(next);
          setPage(1);
        }}
        onClear={() => {
          setQuery('');
          setDraftFilters({});
          setAppliedFilters({});
          setPage(1);
        }}
        onApply={() => {
          setPage(1);
          setAppliedFilters({ ...draftFilters });
        }}
        teams={teams}
        employees={employees}
      />

      {saveOpen ? (
        <form
          onSubmit={handleSavePreset}
          className="flex flex-wrap items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/50 p-3"
        >
          <input
            type="text"
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="Preset name"
            required
            className="h-9 min-w-[200px] flex-1 rounded-lg border border-slate-200 bg-white px-3 text-sm"
          />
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
        {loading ? 'Filtering projects...' : `${totalCount} project${totalCount === 1 ? '' : 's'} matched`}
      </p>

      <SearchResultsPage
        activeTab="projects"
        query={query}
        loading={loading}
        error={error}
        results={results}
        totalCount={totalCount}
        page={page}
        pageSize={20}
        onPageChange={setPage}
        onSelectResult={(item) => item?.url && navigate(item.url)}
        onClear={() => {
          setQuery('');
          setDraftFilters({});
          setAppliedFilters({});
          setPage(1);
        }}
      />
    </div>
  );
}
