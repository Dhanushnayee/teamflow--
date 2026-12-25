import { memo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Archive, Check, Trash2 } from 'lucide-react';
import {
  formatRelativeTime,
  getCategoryStyle,
  getPriorityStyle,
  isSafeActionUrl,
} from '../../utils/notificationHelpers.js';

function NotificationItem({
  notification,
  compact = false,
  onMarkRead,
  onArchive,
  onDelete,
  onNavigate,
}) {
  const navigate = useNavigate();
  const catStyle = getCategoryStyle(notification.category);
  const prioStyle = getPriorityStyle(notification.priority);
  const safeHref = isSafeActionUrl(notification.action_url) ? notification.action_url : '';

  const handleOpen = async () => {
    if (!notification.is_read && onMarkRead) {
      await onMarkRead(notification.id);
    }
    if (safeHref) {
      if (safeHref.startsWith('/')) {
        navigate(safeHref);
      } else {
        window.location.assign(safeHref);
      }
      if (onNavigate) onNavigate();
    }
  };

  return (
    <div
      className={`group flex items-start gap-3 transition-colors ${
        compact ? 'px-3.5 py-2.5' : 'px-5 py-3.5'
      } ${
        notification.is_read
          ? 'bg-white hover:bg-slate-50'
          : 'bg-blue-50/45 hover:bg-blue-50/75'
      }`}
    >
      <span
        className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${
          notification.is_read ? 'bg-slate-300' : catStyle.dotClass
        }`}
      />

      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={handleOpen}
          className="w-full text-left cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <p
              className={`truncate text-xs ${
                notification.is_read
                  ? 'font-medium text-slate-700'
                  : 'font-semibold text-slate-900'
              }`}
            >
              {notification.title}
            </p>
            <span className="shrink-0 text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
              {formatRelativeTime(notification.created_at)}
            </span>
          </div>
          {notification.message && (
            <p
              className={`mt-0.5 text-xs text-slate-500 ${
                compact ? 'line-clamp-2' : 'line-clamp-2 leading-relaxed'
              }`}
            >
              {notification.message}
            </p>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
            <span className={`font-medium ${catStyle.textClass}`}>{catStyle.label}</span>
            <span>·</span>
            <span>{notification.sender_name || 'System'}</span>
            {notification.priority && notification.priority !== 'NORMAL' && (
              <>
                <span>·</span>
                <span className={prioStyle.textClass}>{prioStyle.label}</span>
              </>
            )}
          </div>
        </button>
      </div>

      {!compact && (
        <div className="flex shrink-0 items-center gap-1 pt-0.5">
          {!notification.is_read && onMarkRead && (
            <button
              type="button"
              onClick={() => onMarkRead(notification.id)}
              title="Mark as read"
              aria-label="Mark as read"
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-emerald-700 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
            </button>
          )}
          {!notification.is_archived && onArchive && (
            <button
              type="button"
              onClick={() => onArchive(notification.id)}
              title="Archive"
              aria-label="Archive"
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            >
              <Archive className="h-3.5 w-3.5" />
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(notification.id)}
              title="Delete"
              aria-label="Delete"
              className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default memo(NotificationItem);
