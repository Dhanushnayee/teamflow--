import { memo } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  CalendarDays,
  CheckSquare,
  FolderKanban,
  MessageSquare,
  UsersRound,
  Video,
} from 'lucide-react';
import {
  formatRelativeTime,
  getCategoryStyle,
  isSafeActionUrl,
} from '../../utils/notificationHelpers.js';

const CATEGORY_ICONS = {
  TASK: CheckSquare,
  PROJECT: FolderKanban,
  TEAM: UsersRound,
  CHAT: MessageSquare,
  CALENDAR: CalendarDays,
  MEETING: Video,
  ORGANIZATION: Building2,
};

function ActivityItem({ item }) {
  const catStyle = getCategoryStyle(item.category);
  const Icon = CATEGORY_ICONS[item.category] || CalendarDays;
  const safeHref = isSafeActionUrl(item.action_url) ? item.action_url : null;
  const actionLabel = String(item.action || 'updated').replace(/_/g, ' ');

  const content = (
    <div className="flex items-start gap-3.5 px-5 py-3.5 hover:bg-slate-50 transition-colors">
      <div className="relative flex flex-col items-center shrink-0">
        <span
          className={`flex h-8 w-8 items-center justify-center rounded-full border ${catStyle.bgClass} ${catStyle.textClass}`}
        >
          <Icon className="h-3.5 w-3.5" />
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-800 leading-relaxed min-w-0">
            <span className="font-semibold text-slate-900">
              {item.actor_name || 'TeamFlow Member'}
            </span>{' '}
            <span className="text-slate-500">{actionLabel}</span>
          </p>
          <span className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
            {formatRelativeTime(item.created_at)}
          </span>
        </div>
        <p className="mt-0.5 text-xs font-medium text-slate-700 truncate">
          {item.description}
        </p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          <span className={catStyle.textClass}>{catStyle.label}</span>
          {item.related_object_type ? ` · ${item.related_object_type}` : ''}
        </p>
      </div>
    </div>
  );

  if (safeHref && safeHref.startsWith('/')) {
    return <Link to={safeHref} className="block">{content}</Link>;
  }
  return <div>{content}</div>;
}

export default memo(ActivityItem);
