import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, FolderPlus } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import { listTeams } from '../../services/teamService.js';
import { deleteProject, listProjects } from '../../services/projectService.js';
import ProjectFilters from '../../components/projects/ProjectFilters.jsx';
import ProjectCard from '../../components/projects/ProjectCard.jsx';
import ProjectTable from '../../components/projects/ProjectTable.jsx';
import ConfirmDialog from '../../components/organization/ConfirmDialog.jsx';

export default function ProjectsDirectory() {
  const { activeOrgId, showToast } = useOrganization();

  const [projects, setProjects] = useState([]);
  const [teams, setTeams] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [priority, setPriority] = useState('all');
  const [team, setTeam] = useState('all');
  const [archived, setArchived] = useState('false');
  const [sort, setSort] = useState('-created_at');
  const [viewMode, setViewMode] = useState('grid');

  const [deletingProject, setDeletingProject] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadTeams = useCallback(async () => {
    try {
      const data = await listTeams({
        organization: activeOrgId || undefined,
        page_size: 50,
      });
      setTeams(Array.isArray(data?.results) ? data.results : []);
    } catch {
      setTeams([]);
    }
  }, [activeOrgId]);

  const loadProjects = useCallback(
    async (signal) => {
      setLoading(true);
      setError('');
      try {
        const data = await listProjects(
          {
            organization: activeOrgId || undefined,
            search: search.trim() || undefined,
            status,
            priority,
            team,
            archived,
            sort,
            page,
            page_size: 9,
          },
          signal
        );
        setProjects(Array.isArray(data?.results) ? data.results : []);
        setCount(data?.count ?? 0);
        setTotalPages(data?.total_pages ?? 1);
      } catch (err) {
        if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
        if (!signal?.aborted) {
          setError(extractApiErrorMessage(err, 'Unable to load projects.'));
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [activeOrgId, search, status, priority, team, archived, sort, page]
  );

  useEffect(() => {
    loadTeams();
  }, [loadTeams]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => loadProjects(controller.signal), 120);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [loadProjects]);

  const handleReset = () => {
    setSearch('');
    setStatus('all');
    setPriority('all');
    setTeam('all');
    setArchived('false');
    setSort('-created_at');
    setPage(1);
  };

  const handleConfirmDelete = async () => {
    if (!deletingProject) return;
    setDeleting(true);
    try {
      await deleteProject(deletingProject.id);
      showToast(`Deleted project "${deletingProject.name}".`);
      setDeletingProject(null);
      loadProjects();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to delete project.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">All Projects</h1>
          <p className="mt-1 text-sm text-slate-500 tabular-nums">
            {count} {count === 1 ? 'project' : 'projects'} matching current filters
          </p>
        </div>

        <Link
          to="/projects/create"
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <FolderPlus className="h-4 w-4" aria-hidden="true" />
          Create Project
        </Link>
      </div>

      <ProjectFilters
        search={search}
        status={status}
        priority={priority}
        team={team}
        sort={sort}
        archived={archived}
        viewMode={viewMode}
        teams={teams}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        onStatusChange={(val) => {
          setStatus(val);
          setPage(1);
        }}
        onPriorityChange={(val) => {
          setPriority(val);
          setPage(1);
        }}
        onTeamChange={(val) => {
          setTeam(val);
          setPage(1);
        }}
        onArchivedChange={(val) => {
          setArchived(val);
          setPage(1);
        }}
        onSortChange={(val) => {
          setSort(val);
          setPage(1);
        }}
        onViewModeChange={setViewMode}
        onReset={handleReset}
      />

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {error}
        </div>
      )}

      {viewMode === 'table' ? (
        <ProjectTable
          projects={projects}
          loading={loading}
          page={page}
          totalPages={totalPages}
          totalCount={count}
          onPageChange={setPage}
          onDelete={setDeletingProject}
        />
      ) : loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((idx) => (
            <div key={idx} className="h-60 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white p-12 text-center">
          <h2 className="text-base font-semibold text-slate-900">No projects found</h2>
          <p className="mt-1 text-sm text-slate-500">
            Adjust your filters or create a new project to get started.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Reset Filters
            </button>
            <Link
              to="/projects/create"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              Create Project
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {projects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                onDelete={setDeletingProject}
              />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-500">
              <span className="tabular-nums">
                Page {page} of {totalPages} · {count} total
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(deletingProject)}
        title="Delete Project"
        description={`Permanently delete "${deletingProject?.name || ''}" (${deletingProject?.project_key || ''}) along with its assigned members, milestones, and activity history?`}
        confirmLabel="Delete Project"
        isDestructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingProject(null)}
      />
    </div>
  );
}
