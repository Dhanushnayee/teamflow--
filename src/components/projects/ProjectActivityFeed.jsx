import { Activity } from 'lucide-react';
import { formatRelativeTimestamp } from '../../utils/organizationHelpers.js';

export default function ProjectActivityFeed({
  activities = [],
  loading = false,
  showProjectKey = false,
  emptyMessage = 'No project activity recorded yet.',
}) {
  if (loading) {
    return (
      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        {[1, 2, 3].map((idx) => (
          <div key={idx} className="h-10 animate-pulse rounded bg-slate-100" />
        ))}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      {activities.length === 0 ? (
        <div className="py-8 text-center">
          <Activity className="mx-auto h-6 w-6 text-slate-300" aria-hidden="true" />
          <p className="mt-2 text-xs text-slate-500">{emptyMessage}</p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {activities.map((item) => (
            <li key={item.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-500" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm leading-snug text-slate-800">{item.description}</p>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                  {showProjectKey && item.project_key && (
                    <span className="font-mono font-medium text-slate-500">
                      {item.project_key}
                    </span>
                  )}
                  <span>{item.actor_name || 'System'}</span>
                  <span>·</span>
                  <span className="tabular-nums">{formatRelativeTimestamp(item.created_at)}</span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
