import { ChevronLeft, ChevronRight, Plus, Video } from 'lucide-react';
import CalendarViewSwitcher from './CalendarViewSwitcher.jsx';

export default function CalendarToolbar({
  title,
  activeView,
  onViewChange,
  onPrev,
  onNext,
  onToday,
  onCreateEvent,
  onScheduleMeeting,
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 bg-white px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-center gap-2 min-w-0">
        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
          <button
            type="button"
            onClick={onPrev}
            aria-label="Previous period"
            className="p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-l-lg border-r border-slate-200 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onToday}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            onClick={onNext}
            aria-label="Next period"
            className="p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900 rounded-r-lg border-l border-slate-200 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <h2 className="text-base font-semibold text-slate-900 tracking-tight truncate pl-1 tabular-nums">
          {title}
        </h2>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <CalendarViewSwitcher activeView={activeView} onChange={onViewChange} />
        {onScheduleMeeting && (
          <button
            type="button"
            onClick={onScheduleMeeting}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Video className="h-3.5 w-3.5 text-blue-600" />
            New Meeting
          </button>
        )}
        <button
          type="button"
          onClick={onCreateEvent}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          New Event
        </button>
      </div>
    </div>
  );
}
