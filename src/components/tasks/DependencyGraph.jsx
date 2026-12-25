import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { DEPENDENCY_TYPE_OPTIONS } from '../../utils/taskAutomationHelpers.js';

function shortType(depType) {
  return (
    DEPENDENCY_TYPE_OPTIONS.find((opt) => opt.value === depType)?.short || 'FS'
  );
}

export default function DependencyGraph({
  task,
  blockedBy = [],
  blocking = [],
}) {
  if (!task || (blockedBy.length === 0 && blocking.length === 0)) {
    return null;
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
      <p className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        Dependency Flow
      </p>
      <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
        {/* Upstream blockers */}
        <div className="flex-1 space-y-2">
          {blockedBy.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 px-3 py-2 text-center text-[11px] text-slate-400">
              No blockers
            </div>
          ) : (
            blockedBy.map((dep) => {
              const finished =
                dep.depends_on_status === 'done' ||
                dep.depends_on_status === 'cancelled';
              return (
                <Link
                  key={dep.id}
                  to={`/tasks/${dep.depends_on}`}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors hover:border-blue-400 ${
                    finished
                      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                      : 'border-amber-200 bg-amber-50/70 text-amber-900'
                  }`}
                >
                  <span className="truncate font-medium">
                    <span className="font-mono font-semibold">{dep.depends_on_key}</span>{' '}
                    {dep.depends_on_title}
                  </span>
                  <span className="shrink-0 rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold border border-current/10">
                    {shortType(dep.dependency_type)}
                  </span>
                </Link>
              );
            })
          )}
        </div>

        <ArrowRight className="mx-auto h-4 w-4 shrink-0 rotate-90 text-slate-400 sm:rotate-0" aria-hidden="true" />

        {/* Current focal task */}
        <div className="shrink-0 rounded-lg border-2 border-blue-600 bg-white px-3.5 py-2.5 text-center shadow-sm sm:max-w-[190px]">
          <p className="font-mono text-[11px] font-bold text-blue-700">{task.task_key}</p>
          <p className="mt-0.5 line-clamp-2 text-xs font-semibold text-slate-900">
            {task.title}
          </p>
        </div>

        <ArrowRight className="mx-auto h-4 w-4 shrink-0 rotate-90 text-slate-400 sm:rotate-0" aria-hidden="true" />

        {/* Downstream dependents */}
        <div className="flex-1 space-y-2">
          {blocking.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 px-3 py-2 text-center text-[11px] text-slate-400">
              Blocks nothing
            </div>
          ) : (
            blocking.map((dep) => (
              <Link
                key={dep.id}
                to={`/tasks/${dep.task}`}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 transition-colors hover:border-blue-400"
              >
                <span className="truncate font-medium">
                  <span className="font-mono font-semibold text-slate-500">{dep.task_key}</span>{' '}
                  {dep.task_title}
                </span>
                <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                  {shortType(dep.dependency_type)}
                </span>
              </Link>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
