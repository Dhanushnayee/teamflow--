import { Clock, Flag, Layers } from 'lucide-react';

export default function ProjectProgress({ progress, loading = false, compact = false }) {
  if (loading) {
    return (
      <div className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white" />
    );
  }

  const totalMilestones = progress?.milestones_total ?? 0;
  const completedMilestones = progress?.milestones_completed ?? 0;
  const delayedMilestones = progress?.milestones_delayed ?? 0;
  const milestoneRatio =
    totalMilestones > 0 ? Math.round((completedMilestones / totalMilestones) * 100) : 0;

  if (compact) {
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-medium text-slate-500">Task Progress</span>
          <span className="font-medium text-slate-600">
            {progress?.task_module_ready && progress.progress_percent !== null
              ? `${progress.progress_percent}%`
              : 'Not started'}
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-slate-300 transition-[width] duration-200"
            style={{
              width:
                progress?.task_module_ready && progress.progress_percent !== null
                  ? `${progress.progress_percent}%`
                  : '0%',
            }}
          />
        </div>
        <p className="text-[11px] text-slate-400 tabular-nums">
          {totalMilestones > 0
            ? `${completedMilestones}/${totalMilestones} milestones completed`
            : 'No milestones scheduled'}
        </p>
      </div>
    );
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-blue-600" aria-hidden="true" />
          <h2 className="text-base font-semibold text-slate-900">Project Progress</h2>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
          <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
          {progress?.task_module_ready ? 'Live task progress' : 'Awaiting Task Management'}
        </span>
      </div>

      <div className="mt-4 rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-slate-800">
              {progress?.task_module_ready && progress.progress_percent !== null
                ? `${progress.progress_percent}% Complete`
                : 'Task progress unavailable'}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
              {progress?.message ||
                'Task-based completion percentages will calculate automatically once Phase 7 (Task Management) is connected.'}
            </p>
          </div>
          <span className="shrink-0 font-mono text-sm font-semibold text-slate-400 tabular-nums">
            {progress?.task_module_ready && progress.progress_percent !== null
              ? `${progress.progress_percent}%`
              : '—'}
          </span>
        </div>
      </div>

      <div className="mt-4 border-t border-slate-100 pt-4">
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-1.5 font-medium text-slate-700">
            <Flag className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
            Milestone Completion
          </span>
          <span className="font-semibold text-slate-900 tabular-nums">
            {completedMilestones} of {totalMilestones} ({milestoneRatio}%)
          </span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-blue-600 transition-[width] duration-200"
            style={{ width: `${milestoneRatio}%` }}
          />
        </div>
        {delayedMilestones > 0 && (
          <p className="mt-2 text-xs text-rose-600">
            {delayedMilestones} {delayedMilestones === 1 ? 'milestone is' : 'milestones are'}{' '}
            currently marked delayed.
          </p>
        )}
      </div>
    </section>
  );
}
