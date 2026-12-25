import QuickActions from './QuickActions.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

function getGreeting(hour) {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function WelcomeSection() {
  const { user } = useAuth();
  const displayName =
    user?.first_name ||
    (user?.full_name ? user.full_name.trim().split(/\s+/)[0] : '') ||
    (user?.email ? user.email.split('@')[0] : '') ||
    'there';
  const now = new Date();
  const greeting = getGreeting(now.getHours());
  const formattedDate = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <section
      aria-labelledby="dashboard-heading"
      className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between xl:gap-6"
    >
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500 tabular-nums">
          {formattedDate}
        </p>
        <h1
          id="dashboard-heading"
          className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-[28px]"
        >
          {greeting}, {displayName}
        </h1>
        <p className="mt-1 text-sm text-slate-600 max-w-xl">
          Track active projects, task velocity, team workload, and upcoming deadlines.
        </p>
      </div>

      <QuickActions />
    </section>
  );
}
