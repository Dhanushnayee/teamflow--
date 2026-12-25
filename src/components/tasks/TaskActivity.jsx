import { Activity } from 'lucide-react';
import { formatRelativeTimestamp, getInitials } from '../../utils/organizationHelpers.js';

export default function TaskActivity({ activities = [], loading = false }) {
  if (loading) {
    return (
      <div className="space-y-2.5">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={idx} className="h-10 animate-pulse rounded-lg bg-slate-100" />
        ))}
      </div>
    );
  }

  if (activities.length === 0) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-dashed border-slate-200 px-4 py-6 text-xs text-slate-500">
        <Activity className="h-4 w-4 text-slate-400" aria-hidden="true" />
        No activity recorded yet.
      </div>
    );
  }

  return (
    <ol className="relative space-y-3 border-l border-slate-200 pl-4">
      {activities.map((item) => {
        const actorName = item.actor_details?.full_name || 'System';
        return (
          <li key={item.id} className="relative">
            <span
              className="absolute top-1 -left-[21px] flex h-2.5 w-2.5 items-center justify-center rounded-full border-2 border-white bg-blue-500"
              aria-hidden="true"
            />
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-slate-100 text-[9px] font-semibold text-slate-600">
                  {getInitials(actorName)}
                </span>
                {actorName}
              </span>
              <span className="text-slate-600">{item.description}</span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
              {formatRelativeTimestamp(item.created_at)}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
