import { memo, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Calendar,
  FolderKanban,
  Pin,
  PinOff,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  PROJECT_STATUS_DOT,
  PROJECT_STATUS_TEXT,
  formatShortDate,
} from '../../utils/projectHelpers.js';

function PinnedProjectsSection({
  pinnedProjects,
  allProjects,
  loading,
  busyProjectId,
  compact,
  onPin,
  onUnpin,
  onMove,
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState('');

  const pinnedIdSet = useMemo(
    () => new Set(pinnedProjects.map((p) => Number(p.id))),
    [pinnedProjects]
  );

  const availableProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allProjects
      .filter((p) => !pinnedIdSet.has(Number(p.id)))
      .filter((p) =>
        !q
          ? true
          : `${p.name} ${p.project_key || ''} ${p.description || ''}`.toLowerCase().includes(q)
      );
  }, [allProjects, pinnedIdSet, search]);

  return (
    <section
      aria-label="Pinned projects"
      className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <Pin className="h-4 w-4 text-blue-600 shrink-0 dark:text-blue-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Pinned Projects
          </h2>
          <span className="text-xs font-medium text-slate-500 tabular-nums dark:text-slate-400">
            {pinnedProjects.length}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setPickerOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          {pickerOpen ? (
            <>
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Close
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Pin project
            </>
          )}
        </button>
      </div>

      {pickerOpen ? (
        <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4 space-y-3 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects to pin..."
              aria-label="Search projects to pin"
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          {availableProjects.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {allProjects.length === 0
                ? 'No projects exist yet in this organization.'
                : 'All matching projects are already pinned.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {availableProjects.slice(0, 9).map((project) => (
                <button
                  key={project.id}
                  type="button"
                  disabled={busyProjectId === project.id}
                  onClick={() => onPin(project.id)}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs hover:border-blue-300 hover:bg-blue-50/40 transition-colors cursor-pointer disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-500/60"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-slate-900 dark:text-white">
                      {project.name}
                    </span>
                    <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {project.project_key || project.status_label || project.status}
                    </span>
                  </span>
                  <Pin className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </div>
      ) : null}

      <div className={compact ? 'p-4' : 'p-5'}>
        {loading ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-32 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800"
              />
            ))}
          </div>
        ) : pinnedProjects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 px-6 py-8 text-center dark:border-slate-700">
            <FolderKanban
              className="mx-auto h-7 w-7 text-slate-300 dark:text-slate-600"
              aria-hidden="true"
            />
            <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-200">
              No pinned projects yet
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Pin your most important projects for quick access and live task progress.
            </p>
            {allProjects.length > 0 && !pickerOpen ? (
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Choose projects to pin
              </button>
            ) : null}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {pinnedProjects.map((project, index) => {
              const progress = Math.max(0, Math.min(100, Number(project.computed_progress) || 0));
              const dueLabel = project.end_date ? formatShortDate(project.end_date) : 'No due date';
              return (
                <article
                  key={project.id}
                  className={`flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/40 transition-colors hover:border-slate-300 dark:border-slate-700/90 dark:bg-slate-800/40 dark:hover:border-slate-600 ${
                    compact ? 'p-3.5' : 'p-4'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {project.project_key ? (
                            <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              {project.project_key}
                            </span>
                          ) : null}
                          <span
                            className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                              PROJECT_STATUS_TEXT[project.status] || 'text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                PROJECT_STATUS_DOT[project.status] || 'bg-slate-400'
                              }`}
                              aria-hidden="true"
                            />
                            {project.status_label || project.status}
                          </span>
                        </div>
                        <Link
                          to={`/projects/${project.id}`}
                          className="mt-0.5 block truncate text-sm font-semibold text-slate-900 hover:text-blue-600 dark:text-white dark:hover:text-blue-400"
                        >
                          {project.name}
                        </Link>
                      </div>

                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => onMove(index, index - 1)}
                          disabled={index === 0}
                          aria-label={`Move ${project.name} earlier`}
                          title="Move earlier"
                          className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-30 cursor-pointer dark:hover:bg-slate-700 dark:hover:text-slate-200"
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onMove(index, index + 1)}
                          disabled={index === pinnedProjects.length - 1}
                          aria-label={`Move ${project.name} later`}
                          title="Move later"
                          className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-30 cursor-pointer dark:hover:bg-slate-700 dark:hover:text-slate-200"
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onUnpin(project.id)}
                          disabled={busyProjectId === project.id}
                          aria-label={`Unpin ${project.name}`}
                          title="Unpin project"
                          className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer disabled:opacity-50 dark:hover:bg-rose-500/20 dark:hover:text-rose-300"
                        >
                          <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {!compact && project.description ? (
                      <p className="line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                        {project.description}
                      </p>
                    ) : null}

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-500 dark:text-slate-400">
                          {project.total_tasks_count > 0
                            ? `${project.completed_tasks_count}/${project.total_tasks_count} tasks done`
                            : 'Progress'}
                        </span>
                        <span className="font-semibold text-slate-800 tabular-nums dark:text-slate-200">
                          {progress}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                        <div
                          className="h-full rounded-full bg-blue-600 transition-all duration-300 dark:bg-blue-500"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-200/70 pt-2.5 text-[11px] dark:border-slate-700/70">
                    <span className="inline-flex items-center gap-1 text-slate-500 tabular-nums dark:text-slate-400">
                      <Calendar className="h-3 w-3" aria-hidden="true" />
                      {dueLabel}
                    </span>
                    <Link
                      to={`/projects/${project.id}`}
                      className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                    >
                      Open
                      <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

export default memo(PinnedProjectsSection);
