import { memo } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AtSign,
  Bell,
  CheckSquare,
  ExternalLink,
  FileText,
  FolderKanban,
  UsersRound,
  Video,
} from 'lucide-react';
import { formatRelativeTime } from '../../utils/notificationHelpers.js';

const KIND_ICON = {
  TASK: CheckSquare,
  PROJECT: FolderKanban,
  TEAM: UsersRound,
  MENTION: AtSign,
  FILE: FileText,
  MEETING: Video,
  CALENDAR: Video,
  NOTIFICATION: Bell,
};

function RecentUpdatesSection({ updates = [], loading, compact }) {
  return (
    <section
      aria-label="Recent updates"
      className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-blue-600 shrink-0 dark:text-blue-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Recent Updates
          </h2>
        </div>
        <Link
          to="/activity"
          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400"
        >
          Activity Center
          <ExternalLink className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>

      <div>
        {loading ? (
          <div className="space-y-2.5 p-5">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-12 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800"
              />
            ))}
          </div>
        ) : updates.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <Activity
              className="mx-auto h-6 w-6 text-slate-300 dark:text-slate-600"
              aria-hidden="true"
            />
            <p className="mt-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              No recent activity yet
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Task changes, comments, files, and meeting updates will appear here.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {updates.map((item) => {
              const Icon = KIND_ICON[item.kind] || Activity;
              return (
                <li key={item.id}>
                  <Link
                    to={item.href}
                    className={`flex items-start gap-3 px-5 transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40 ${
                      compact ? 'py-2.5' : 'py-3'
                    }`}
                  >
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-slate-800 leading-snug dark:text-slate-200">
                        {item.unread ? (
                          <span
                            className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-blue-600 align-middle"
                            aria-label="Unread"
                          />
                        ) : null}
                        {item.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {item.meta} · {formatRelativeTime(item.timestamp)}
                      </p>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

export default memo(RecentUpdatesSection);
