import { Clock } from 'lucide-react';
import { FILE_ACTIVITY_LABELS } from '../../utils/fileHelpers.js';
import { formatRelativeTimestamp } from '../../utils/organizationHelpers.js';

export default function FileActivityTimeline({ activities = [] }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
      <div className="flex items-center gap-2">
        <Clock className="h-4 w-4 text-slate-500" aria-hidden="true" />
        <h2 className="text-sm font-semibold text-slate-900">Activity Timeline</h2>
      </div>

      {activities.length === 0 ? (
        <p className="py-4 text-center text-xs text-slate-400">No activity recorded yet.</p>
      ) : (
        <ol className="relative space-y-3 border-l border-slate-200 pl-4">
          {activities.map((item) => {
            const label = FILE_ACTIVITY_LABELS[item.action] || item.action;
            const detail =
              item.metadata?.filename ||
              item.metadata?.to ||
              (item.metadata?.new_version ? `v${item.metadata.new_version}` : '') ||
              (item.metadata?.version ? `v${item.metadata.version}` : '');
            return (
              <li key={item.id} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-blue-500"
                />
                <p className="text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">
                    {item.actor_name || 'Member'}
                  </span>{' '}
                  {label}
                  {detail ? (
                    <span className="font-medium text-slate-800"> ({detail})</span>
                  ) : null}
                </p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  {formatRelativeTimestamp(item.created_at)}
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
