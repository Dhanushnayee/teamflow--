import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Eye,
  ListTodo,
  UserCheck,
} from 'lucide-react';

export default function TaskStats({ stats, loading = false }) {
  const cards = [
    {
      id: 'total',
      label: 'Total Tasks',
      value: stats?.total_tasks ?? 0,
      note: 'All statuses',
      icon: ClipboardList,
      iconStyle: 'bg-slate-100 text-slate-700',
    },
    {
      id: 'my_tasks',
      label: 'My Tasks',
      value: stats?.my_tasks ?? 0,
      note: 'Assigned to you',
      icon: UserCheck,
      iconStyle: 'bg-indigo-50 text-indigo-600',
    },
    {
      id: 'todo',
      label: 'Todo',
      value: stats?.todo_tasks ?? 0,
      note: 'Queued for sprint',
      icon: ListTodo,
      iconStyle: 'bg-sky-50 text-sky-600',
    },
    {
      id: 'in_progress',
      label: 'In Progress',
      value: stats?.in_progress_tasks ?? 0,
      note: 'Active work',
      icon: Clock3,
      iconStyle: 'bg-blue-50 text-blue-600',
    },
    {
      id: 'in_review',
      label: 'In Review',
      value: stats?.in_review_tasks ?? 0,
      note: 'Awaiting sign-off',
      icon: Eye,
      iconStyle: 'bg-amber-50 text-amber-600',
    },
    {
      id: 'completed',
      label: 'Completed',
      value: stats?.completed_tasks ?? 0,
      note: 'Marked done',
      icon: CheckCircle2,
      iconStyle: 'bg-emerald-50 text-emerald-600',
    },
    {
      id: 'overdue',
      label: 'Overdue',
      value: stats?.overdue_tasks ?? 0,
      note: 'Past due date',
      icon: AlertTriangle,
      iconStyle: 'bg-rose-50 text-rose-600',
    },
  ];

  return (
    <section
      aria-label="Task statistics"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.id}
            className={`flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300 ${
              card.id === 'overdue' ? 'col-span-2 sm:col-span-1' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-xs font-medium text-slate-500">
                {card.label}
              </p>
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${card.iconStyle}`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </div>
            <div className="mt-3">
              {loading ? (
                <div className="h-7 w-12 animate-pulse rounded bg-slate-100" />
              ) : (
                <p className="text-2xl font-semibold leading-7 tracking-tight text-slate-900 tabular-nums">
                  {card.value}
                </p>
              )}
              <p className="mt-1 truncate text-xs text-slate-500">{card.note}</p>
            </div>
          </div>
        );
      })}
    </section>
  );
}
