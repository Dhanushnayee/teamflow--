import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  FolderKanban,
  PauseCircle,
  PlayCircle,
} from 'lucide-react';

export default function ProjectStats({ stats, loading = false }) {
  const cards = [
    {
      id: 'total',
      label: 'Total Projects',
      value: stats?.total_projects ?? 0,
      note: stats?.archived_projects
        ? `${stats.archived_projects} archived`
        : 'Active portfolio',
      icon: FolderKanban,
      iconStyle: 'bg-blue-50 text-blue-600',
    },
    {
      id: 'active',
      label: 'Active',
      value: stats?.active_projects ?? 0,
      note: 'Currently in delivery',
      icon: PlayCircle,
      iconStyle: 'bg-emerald-50 text-emerald-600',
    },
    {
      id: 'completed',
      label: 'Completed',
      value: stats?.completed_projects ?? 0,
      note: 'Delivered milestones',
      icon: CheckCircle2,
      iconStyle: 'bg-indigo-50 text-indigo-600',
    },
    {
      id: 'on_hold',
      label: 'On Hold',
      value: stats?.on_hold_projects ?? 0,
      note: 'Paused or blocked',
      icon: PauseCircle,
      iconStyle: 'bg-amber-50 text-amber-600',
    },
    {
      id: 'overdue',
      label: 'Overdue',
      value: stats?.overdue_projects ?? 0,
      note: 'Past target end date',
      icon: AlertTriangle,
      iconStyle: 'bg-rose-50 text-rose-600',
    },
    {
      id: 'deadlines',
      label: 'Due Soon',
      value: stats?.upcoming_deadlines_count ?? 0,
      note: 'Next 45 days',
      icon: CalendarClock,
      iconStyle: 'bg-slate-100 text-slate-700',
    },
  ];

  return (
    <section
      aria-label="Project statistics"
      className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-6"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.id}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-500">{card.label}</p>
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${card.iconStyle}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <div className="mt-3">
              {loading ? (
                <div className="h-7 w-14 animate-pulse rounded bg-slate-100" />
              ) : (
                <p className="text-2xl font-semibold leading-7 tracking-tight text-slate-900 tabular-nums">
                  {card.value}
                </p>
              )}
              <p className="mt-1 text-xs text-slate-500">{card.note}</p>
            </div>
          </div>
        );
      })}
    </section>
  );
}
