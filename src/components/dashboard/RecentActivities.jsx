import { memo } from 'react';
import {
  CheckCircle2,
  FolderPlus,
  MessageSquareText,
  RefreshCw,
  UserCheck,
  UserPlus,
} from 'lucide-react';

const ACTIVITY_META = {
  project_created: {
    icon: FolderPlus,
    tone: 'text-blue-600 bg-blue-50',
  },
  task_assigned: {
    icon: UserCheck,
    tone: 'text-indigo-600 bg-indigo-50',
  },
  task_completed: {
    icon: CheckCircle2,
    tone: 'text-emerald-600 bg-emerald-50',
  },
  member_added: {
    icon: UserPlus,
    tone: 'text-blue-600 bg-blue-50',
  },
  project_updated: {
    icon: RefreshCw,
    tone: 'text-slate-600 bg-slate-100',
  },
  comment_added: {
    icon: MessageSquareText,
    tone: 'text-indigo-600 bg-indigo-50',
  },
};

function RecentActivities({ activities }) {
  return (
    <article className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white">
      <div className="flex items-start justify-between gap-2 border-b border-slate-200 px-5 py-4">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-slate-900">
            Recent Activities
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Latest project, task, and team updates
          </p>
        </div>
        <span className="font-mono text-xs text-slate-500 tabular-nums">
          {activities.length}
        </span>
      </div>

      {activities.length === 0 ? (
        <div className="px-5 py-10 text-center text-xs text-slate-500">
          No activities recorded for the selected filters.
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {activities.map((activity) => {
            const meta = ACTIVITY_META[activity.type] || ACTIVITY_META.project_updated;
            const Icon = meta.icon;
            return (
              <li
                key={activity.id}
                className="flex items-start gap-3 px-5 py-3.5 hover:bg-slate-50/70 transition-colors"
              >
                <div className="relative shrink-0">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-[11px] font-semibold text-white">
                    {activity.actorInitials}
                  </span>
                  <span
                    className={`absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full ring-2 ring-white ${meta.tone}`}
                  >
                    <Icon className="h-2.5 w-2.5" aria-hidden="true" />
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-xs leading-relaxed text-slate-700 sm:text-[13px]">
                    <span className="font-semibold text-slate-900">
                      {activity.actorName}
                    </span>{' '}
                    {activity.description}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                    <span>{activity.projectName}</span>
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    <span>{activity.timeLabel}</span>
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}

export default memo(RecentActivities);
