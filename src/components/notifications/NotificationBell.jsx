import { useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext.jsx';
import NotificationDropdown from './NotificationDropdown.jsx';
import UnreadBadge from './UnreadBadge.jsx';

export default function NotificationBell({ onOpenDropdown }) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);
  const {
    recentNotifications,
    unreadCount,
    loading,
    markOneRead,
    markAllRead,
  } = useNotifications();

  useEffect(() => {
    const onOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const onEscape = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEscape);
    };
  }, []);

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((prev) => {
            const next = !prev;
            if (next && onOpenDropdown) onOpenDropdown();
            return next;
          });
        }}
        aria-label="Notifications"
        aria-expanded={open}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
      >
        <Bell className="h-[19px] w-[19px]" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="pointer-events-none absolute right-1 top-1">
            <UnreadBadge count={unreadCount} />
          </span>
        )}
      </button>

      {open && (
        <NotificationDropdown
          notifications={recentNotifications}
          unreadCount={unreadCount}
          loading={loading}
          onMarkRead={markOneRead}
          onMarkAllRead={markAllRead}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}
