import { Link } from 'react-router-dom';
import { BarChart3, FolderPlus, ListPlus, Users } from 'lucide-react';

const ACTIONS = [
  {
    id: 'create-project',
    label: 'Create Project',
    to: '/projects/create',
    icon: FolderPlus,
    primary: true,
  },
  {
    id: 'create-task',
    label: 'Create Task',
    to: '/tasks',
    icon: ListPlus,
    primary: false,
  },
  {
    id: 'create-team',
    label: 'Create Team',
    to: '/teams',
    icon: Users,
    primary: false,
  },
  {
    id: 'view-reports',
    label: 'View Reports',
    to: '/reports',
    icon: BarChart3,
    primary: false,
  },
];

export default function QuickActions() {
  return (
    <div
      aria-label="Quick actions"
      className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0"
    >
      {ACTIONS.map((action) => {
        const Icon = action.icon;
        return (
          <Link
            key={action.id}
            to={action.to}
            className={[
              'inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2',
              action.primary
                ? 'bg-blue-600 text-white hover:bg-blue-700'
                : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900',
            ].join(' ')}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{action.label}</span>
          </Link>
        );
      })}
    </div>
  );
}
