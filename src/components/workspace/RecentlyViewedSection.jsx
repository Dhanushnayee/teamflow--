import { memo } from 'react';
import { Link } from 'react-router-dom';
import { CheckSquare, Clock, FolderKanban } from 'lucide-react';
import { formatRelativeTime } from '../../utils/notificationHelpers.js';

function RecentlyViewedSection({ recentProjects = [], recentTasks = [], onOpenTask }) {
  const isEmpty = recentProjects.length === 0 && recentTasks.length === 0;

  return (
    <section
      aria-label="Recently viewed"
      className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
    >
      <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
        <Clock className="h-4 w-4 text-blue-600 shrink-0 dark:text-blue-400" aria-hidden="true" />
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          Recently Viewed
        </h2>
      </div>

      {isEmpty ? (
        <div className="px-5 py-7 text-center">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Projects and tasks you open will automatically appear here for quick return.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {recentProjects.length > 0 ? (
            <div className="p-4 space-y-1.5">
              <p className="px-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Projects
              </p>
              {recentProjects.slice(0, 4).map((project) => (
                <Link
                  key={`rp-${project.id}`}
                  to={`/projects/${project.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50 transition-colors dark:hover:bg-slate-800/50"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <FolderKanban className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                      {project.name}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] text-slate-400">
                    {formatRelativeTime(project.viewed_at)}
                  </span>
                </Link>
              ))}
            </div>
          ) : null}

          {recentTasks.length > 0 ? (
            <div className="p-4 space-y-1.5">
              <p className="px-1 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Tasks
              </p>
              {recentTasks.slice(0, 5).map((task) => (
                <button
                  key={`rt-${task.id}`}
                  type="button"
                  onClick={() => onOpenTask(task.id)}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-slate-50 transition-colors cursor-pointer dark:hover:bg-slate-800/50"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <CheckSquare className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span className="font-mono text-[11px] text-slate-400 shrink-0">
                      {task.task_key}
                    </span>
                    <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                      {task.title}
                    </span>
                  </span>
                  <span className="shrink-0 text-[11px] text-slate-400">
                    {formatRelativeTime(task.viewed_at)}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

export default memo(RecentlyViewedSection);
