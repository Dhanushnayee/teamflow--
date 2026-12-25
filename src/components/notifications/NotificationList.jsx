import NotificationEmptyState from './NotificationEmptyState.jsx';
import NotificationItem from './NotificationItem.jsx';

export default function NotificationList({
  notifications = [],
  loading = false,
  compact = false,
  emptyTitle,
  emptyDescription,
  onMarkRead,
  onArchive,
  onDelete,
  onNavigate,
}) {
  if (loading && notifications.length === 0) {
    return (
      <div className="space-y-2.5 p-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-14 rounded-lg bg-slate-100 animate-pulse" />
        ))}
      </div>
    );
  }

  if (notifications.length === 0) {
    return <NotificationEmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className="divide-y divide-slate-100">
      {notifications.map((n) => (
        <NotificationItem
          key={n.id}
          notification={n}
          compact={compact}
          onMarkRead={onMarkRead}
          onArchive={onArchive}
          onDelete={onDelete}
          onNavigate={onNavigate}
        />
      ))}
    </div>
  );
}
