const VIEW_OPTIONS = [
  { id: 'dayGridMonth', label: 'Month' },
  { id: 'timeGridWeek', label: 'Week' },
  { id: 'timeGridDay', label: 'Day' },
  { id: 'listMonth', label: 'Schedule' },
];

export default function CalendarViewSwitcher({ activeView, onChange }) {
  return (
    <div
      className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5"
      role="tablist"
      aria-label="Calendar view"
    >
      {VIEW_OPTIONS.map((view) => {
        const active = activeView === view.id;
        return (
          <button
            key={view.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(view.id)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              active
                ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                : 'text-slate-600 hover:text-slate-900 border border-transparent'
            }`}
          >
            {view.label}
          </button>
        );
      })}
    </div>
  );
}
