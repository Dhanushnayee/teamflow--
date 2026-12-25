import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus, RefreshCw, UsersRound } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import { deleteTeam, listTeams } from '../../services/teamService.js';
import TeamFilters from '../../components/teams/TeamFilters.jsx';
import TeamCard from '../../components/teams/TeamCard.jsx';
import TeamTable from '../../components/teams/TeamTable.jsx';
import ConfirmDialog from '../../components/organization/ConfirmDialog.jsx';

const PAGE_SIZE = 6;

export default function TeamsDirectory() {
  const { activeOrgId, activeOrganization, showToast } = useOrganization();

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [department, setDepartment] = useState('all');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState('name');
  const [viewMode, setViewMode] = useState('grid');
  const [page, setPage] = useState(1);

  const [teams, setTeams] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [deletingTarget, setDeletingTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [search]);

  const fetchTeams = useCallback(
    async (signal) => {
      if (!activeOrgId) return;
      setLoading(true);
      setError('');
      try {
        const data = await listTeams(
          {
            organization: activeOrgId,
            search: debouncedSearch || undefined,
            department: department !== 'all' ? department : undefined,
            status: status !== 'all' ? status : undefined,
            sort,
            page,
            page_size: PAGE_SIZE,
          },
          signal
        );
        setTeams(Array.isArray(data?.results) ? data.results : []);
        setDepartments(Array.isArray(data?.departments) ? data.departments : []);
        setTotalCount(Number(data?.count) || 0);
        setTotalPages(Math.max(Number(data?.total_pages) || 1, 1));
      } catch (err) {
        if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
        setError(extractApiErrorMessage(err, 'Unable to load teams directory.'));
      } finally {
        setLoading(false);
      }
    },
    [activeOrgId, debouncedSearch, department, status, sort, page]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchTeams(controller.signal);
    return () => controller.abort();
  }, [fetchTeams]);

  const handleReset = () => {
    setSearch('');
    setDebouncedSearch('');
    setDepartment('all');
    setStatus('all');
    setSort('name');
    setPage(1);
  };

  const handleConfirmDelete = async () => {
    if (!deletingTarget) return;
    setDeleting(true);
    try {
      const name = deletingTarget.name;
      await deleteTeam(deletingTarget.id);
      setDeletingTarget(null);
      showToast(`Deleted team '${name}'.`);
      if (teams.length === 1 && page > 1) {
        setPage((prev) => prev - 1);
      } else {
        fetchTeams();
      }
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Failed to delete team.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  const startItem = totalCount === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const endItem = Math.min(page * PAGE_SIZE, totalCount);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Teams Directory
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {activeOrganization
              ? `Browse, filter, and manage teams inside ${activeOrganization.name}.`
              : 'Select an organization to browse teams.'}
          </p>
        </div>

        <Link
          to="/teams/create"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Create Team
        </Link>
      </div>

      <TeamFilters
        search={search}
        department={department}
        status={status}
        sort={sort}
        viewMode={viewMode}
        departments={departments}
        onSearchChange={setSearch}
        onDepartmentChange={(val) => {
          setDepartment(val);
          setPage(1);
        }}
        onStatusChange={(val) => {
          setStatus(val);
          setPage(1);
        }}
        onSortChange={(val) => {
          setSort(val);
          setPage(1);
        }}
        onViewModeChange={setViewMode}
        onReset={handleReset}
      />

      {error ? (
        <div
          role="alert"
          className="flex flex-col items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 sm:flex-row sm:items-center"
        >
          <p className="text-sm text-rose-700">{error}</p>
          <button
            type="button"
            onClick={() => fetchTeams()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : null}

      {viewMode === 'list' ? (
        <TeamTable
          teams={teams}
          loading={loading}
          page={page}
          pageSize={PAGE_SIZE}
          totalCount={totalCount}
          totalPages={totalPages}
          onPageChange={setPage}
          onDelete={setDeletingTarget}
          onClearFilters={handleReset}
        />
      ) : (
        <>
          {loading ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white"
                />
              ))}
            </div>
          ) : teams.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                <UsersRound className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-base font-semibold text-slate-900">
                No matching teams found
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Clear active filters or create a new team.
              </p>
              <div className="mt-5 flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleReset}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Clear Filters
                </button>
                <Link
                  to="/teams/create"
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  Create Team
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {teams.map((team) => (
                <TeamCard key={team.id} team={team} />
              ))}
            </div>
          )}

          <div className="flex flex-col items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 sm:flex-row">
            <p className="text-xs text-slate-600 tabular-nums">
              {totalCount === 0
                ? 'Showing 0 teams'
                : `Showing ${startItem}–${endItem} of ${totalCount} teams`}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => p - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Previous
              </button>
              <span className="px-2 text-xs font-medium text-slate-700 tabular-nums">
                Page {page} of {Math.max(1, totalPages)}
              </span>
              <button
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </>
      )}

      <ConfirmDialog
        open={Boolean(deletingTarget)}
        title="Delete Team"
        description={`Are you sure you want to delete "${deletingTarget?.name || ''}" and remove its team membership assignments? Organization employees will not be deleted.`}
        confirmLabel="Delete Team"
        isDestructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingTarget(null)}
      />
    </div>
  );
}
