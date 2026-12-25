import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { useAnalyticsRefs } from '../../hooks/useAnalyticsRefs.js';
import { searchService } from '../../services/searchService.js';
import SearchSubNav from '../../components/search/SearchSubNav.jsx';
import EmployeeAdvancedFilters from '../../components/search/EmployeeAdvancedFilters.jsx';
import SearchResultsPage from './SearchResultsPage.jsx';

export default function AdvancedEmployeeSearch() {
  const navigate = useNavigate();
  const { activeOrg } = useOrganization();
  const { teams, employees } = useAnalyticsRefs(activeOrg?.id);

  const [mode, setMode] = useState('employees');
  const [query, setQuery] = useState('');
  const [draftFilters, setDraftFilters] = useState({});
  const [appliedFilters, setAppliedFilters] = useState({});
  const [page, setPage] = useState(1);

  const [results, setResults] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const runSearch = useCallback(async () => {
    if (!activeOrg?.id) return;
    setLoading(true);
    setError('');
    try {
      const fn = mode === 'teams' ? searchService.advancedTeams : searchService.advancedEmployees;
      const data = await fn({
        organization: activeOrg.id,
        q: query.trim(),
        ...appliedFilters,
        page,
        page_size: 20,
      });
      setResults(data.results || []);
      setTotalCount(data.count || 0);
    } catch (err) {
      setError(err?.response?.data?.message || `Unable to search ${mode}.`);
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, mode, query, appliedFilters, page]);

  useEffect(() => {
    runSearch();
  }, [runSearch]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setDraftFilters({});
    setAppliedFilters({});
    setPage(1);
  };

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Employee &amp; Team Search
          </h1>
          <p className="text-sm text-slate-500">
            Search and filter organization members and teams using live directory data.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
          <button
            type="button"
            onClick={() => switchMode('employees')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              mode === 'employees' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Employees
          </button>
          <button
            type="button"
            onClick={() => switchMode('teams')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              mode === 'teams' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Teams
          </button>
        </div>
      </div>

      <SearchSubNav />

      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={
          mode === 'employees'
            ? 'Search by name, job title, department, or email...'
            : 'Search team name, department, or description...'
        }
        className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3.5 text-sm"
      />

      <EmployeeAdvancedFilters
        mode={mode}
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

      <p className="text-xs text-slate-500">
        {loading ? `Searching ${mode}...` : `${totalCount} ${mode === 'teams' ? 'team' : 'employee'}${totalCount === 1 ? '' : 's'} matched`}
      </p>

      <SearchResultsPage
        activeTab={mode}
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
