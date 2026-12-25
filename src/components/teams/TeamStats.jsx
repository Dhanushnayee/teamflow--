import { Layers, UserCheck, UserPlus, Users, UsersRound } from 'lucide-react';

export default function TeamStats({ overview, loading = false }) {
  const cards = [
    {
      id: 'total-teams',
      label: 'Total Teams',
      value: overview?.total_teams ?? 0,
      note: 'Configured in organization',
      icon: Layers,
      iconStyle: 'bg-blue-50 text-blue-600',
    },
    {
      id: 'active-teams',
      label: 'Active Teams',
      value: overview?.active_teams ?? 0,
      note: 'Currently active status',
      icon: UsersRound,
      iconStyle: 'bg-emerald-50 text-emerald-600',
    },
    {
      id: 'team-members',
      label: 'Memberships',
      value: overview?.total_team_members ?? 0,
      note: `${overview?.unique_assigned_employees ?? 0} unique assigned`,
      icon: Users,
      iconStyle: 'bg-indigo-50 text-indigo-600',
    },
    {
      id: 'available',
      label: 'Available',
      value: overview?.available_employees ?? 0,
      note: 'Unassigned employees',
      icon: UserPlus,
      iconStyle: 'bg-amber-50 text-amber-600',
    },
    {
      id: 'avg-size',
      label: 'Average Team Size',
      value: overview?.average_team_size ?? 0,
      note: 'Members per team',
      icon: UserCheck,
      iconStyle: 'bg-slate-100 text-slate-700',
      spanFullMobile: true,
    },
  ];

  return (
    <section
      aria-label="Team statistics"
      className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.id}
            className={`flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300 sm:p-5 ${
              card.spanFullMobile ? 'col-span-2 lg:col-span-1' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-xs font-medium text-slate-500">{card.label}</p>
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg sm:h-9 sm:w-9 ${card.iconStyle}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            </div>
            <div className="mt-3">
              {loading ? (
                <div className="h-7 w-16 animate-pulse rounded bg-slate-100" />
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
