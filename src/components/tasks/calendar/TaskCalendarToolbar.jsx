import { ChevronLeft, ChevronRight, Plus, RefreshCw } from 'lucide-react';
import { CALENDAR_VIEWS } from '../../../utils/taskCalendarHelpers.js';

export default function TaskCalendarToolbar({
  heading,
  activeView,
  onViewChange,
  onPrev,
  onNext,
  onToday,
  onRefresh,
  onCreateTask,
  canCreate = false,
  refreshing = false,
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-slate-200/80 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
          <button
            type="button"
            onClick={onPrev}
            aria-label="Previous period"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onToday}
            className="h-8 rounded-md px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            onClick={onNext}
            aria-label="Next period"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <h2 className="pl-1 text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
          {heading}
        </h2>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div
          role="tablist"
          aria-label="Calendar view mode"
          className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100/80 p-0.5"
        >
          {CALENDAR_VIEWS.map((view) => {
            const active = activeView === view.id;
            return (
              <button
                key={view.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onViewChange?.(view.id)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {view.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onRefresh}
          aria-label="Refresh task calendar"
          title="Refresh"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
        </button>

        {canCreate && (
          <button
            type="button"
            onClick={onCreateTask}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-700 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New Task
          </button>
        )}
      </div>
    </div>
  );
}
