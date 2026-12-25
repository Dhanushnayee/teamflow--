import { Link } from 'react-router-dom';
import { CheckCheck, Settings } from 'lucide-react';
import NotificationList from './NotificationList.jsx';

export default function NotificationDropdown({
  notifications = [],
  unreadCount = 0,
  loading = false,
  onMarkRead,
  onMarkAllRead,
  onClose,
}) {
  return (
    <div
      role="dialog"
      aria-label="Notifications preview"
      className="absolute right-0 top-[calc(100%+8px)] z-40 w-80 sm:w-96 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Notifications</h2>
          {unreadCount > 0 && (
            <span className="text-[11px] font-medium text-blue-700 tabular-nums">
              {unreadCount} unread
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all
            </button>
          )}
          <Link
            to="/settings/notifications"
            onClick={onClose}
            aria-label="Notification settings"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <Settings className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      <div className="max-h-80 overflow-y-auto main-scroll">
        <NotificationList
          notifications={notifications.slice(0, 6)}
          loading={loading}
          compact
          emptyTitle="All caught up"
          emptyDescription="New task, meeting, and workspace updates will appear here in real time."
          onMarkRead={onMarkRead}
          onNavigate={onClose}
        />
      </div>

      <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs">
        <Link
          to="/activity"
          onClick={onClose}
          className="font-medium text-slate-600 hover:text-slate-900"
        >
          Activity Center
        </Link>
        <Link
          to="/notifications"
          onClick={onClose}
          className="font-medium text-blue-700 hover:text-blue-800"
        >
          View all →
        </Link>
      </div>
    </div>
  );
}
