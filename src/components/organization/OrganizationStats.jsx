import { Building2, Calendar, FolderKanban, UserCheck, Users } from 'lucide-react';
import { formatReadableDate } from '../../utils/organizationHelpers.js';

export default function OrganizationStats({ stats, loading = false }) {
  const cards = [
    {
      id: 'employees',
      label: 'Total Employees',
      value: stats?.total_employees ?? 0,
      note: 'Across all departments',
      icon: Users,
      iconStyle: 'bg-blue-50 text-blue-600',
    },
    {
      id: 'active',
      label: 'Active Members',
      value: stats?.active_members ?? 0,
      note: 'Currently active status',
      icon: UserCheck,
      iconStyle: 'bg-emerald-50 text-emerald-600',
    },
    {
      id: 'teams',
      label: 'Total Teams',
      value: stats?.total_teams ?? 0,
      note: 'Configured in organization',
      icon: Building2,
      iconStyle: 'bg-indigo-50 text-indigo-600',
    },
    {
      id: 'projects',
      label: 'Total Projects',
      value: stats?.total_projects ?? 0,
      note: 'Tracked in organization',
      icon: FolderKanban,
      iconStyle: 'bg-amber-50 text-amber-600',
    },
    {
      id: 'created',
      label: 'Created Date',
      value: stats?.created_at ? formatReadableDate(stats.created_at) : '—',
      note: 'Workspace inception date',
      icon: Calendar,
      iconStyle: 'bg-slate-100 text-slate-700',
      isDate: true,
    },
  ];

  return (
    <section
      aria-label="Organization statistics"
      className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        return (
          <div
            key={card.id}
            className={`flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300 sm:p-5 ${
              card.isDate ? 'col-span-2 lg:col-span-1' : ''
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
                <div className="h-7 w-20 animate-pulse rounded bg-slate-100" />
              ) : (
                <p
                  className={`font-semibold tracking-tight text-slate-900 ${
                    card.isDate
                      ? 'whitespace-nowrap text-lg leading-7'
                      : 'text-2xl tabular-nums leading-7'
                  }`}
                >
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
