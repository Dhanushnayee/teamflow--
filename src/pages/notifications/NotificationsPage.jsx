import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCheck, ChevronLeft, ChevronRight, Settings, Trash2 } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { useNotifications } from '../../context/NotificationContext.jsx';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import {
  listArchivedNotifications,
  listNotifications,
} from '../../services/notificationService.js';
import NotificationFilters from '../../components/notifications/NotificationFilters.jsx';
import NotificationList from '../../components/notifications/NotificationList.jsx';

const PAGE_SIZE = 15;

export default function NotificationsPage() {
  const { activeOrgId, showToast } = useOrganization();
  const {
    actorId,
    unreadCount,
    markOneRead,
    markAllRead,
    archiveOne,
    deleteOne,
    clearRead,
  } = useNotifications();

  const [tab, setTab] = useState('all');
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchList = useCallback(async () => {
    if (!activeOrgId) return;
    setLoading(true);
    setError('');
    try {
      const params = {
        organization: activeOrgId,
        category: category || undefined,
        search: search.trim() || undefined,
        page_size: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      };
      if (tab === 'unread') params.is_read = 'false';
      if (tab === 'read') params.is_read = 'true';

      const fetcher = tab === 'archived' ? listArchivedNotifications : listNotifications;
      const data = await fetcher(params, actorId);
      setRows(Array.isArray(data?.results) ? data.results : []);
      setTotal(Number(data?.count) || 0);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load notifications.'));
    } finally {
      setLoading(false);
    }
  }, [activeOrgId, actorId, category, page, search, tab]);

  useEffect(() => {
    fetchList();
  }, [fetchList, unreadCount]);

  const handleMarkRead = async (id) => {
    await markOneRead(id);
    fetchList();
  };

  const handleMarkAll = async () => {
    await markAllRead();
    showToast('All notifications marked as read.');
    fetchList();
  };

  const handleArchive = async (id) => {
    await archiveOne(id);
    showToast('Notification archived.');
    fetchList();
  };

  const handleDelete = async (id) => {
    await deleteOne(id);
    showToast('Notification deleted.');
    fetchList();
  };

  const handleClearRead = async () => {
    const res = await clearRead();
    showToast(`Cleared ${res?.deleted ?? 0} read notification(s).`);
    setPage(0);
    fetchList();
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="mx-auto max-w-[1060px] space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Real-time alerts across tasks, projects, teams, chat, calendar events, and meetings.
            {unreadCount > 0 ? ` ${unreadCount} unread.` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </button>
          )}
          <button
            type="button"
            onClick={handleClearRead}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear read
          </button>
          <Link
            to="/settings/notifications"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Settings className="h-3.5 w-3.5" />
            Preferences
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <NotificationFilters
          tab={tab}
          onTabChange={(next) => {
            setTab(next);
            setPage(0);
          }}
          category={category}
          onCategoryChange={(next) => {
            setCategory(next);
            setPage(0);
          }}
          search={search}
          onSearchChange={(next) => {
            setSearch(next);
            setPage(0);
          }}
        />

        <NotificationList
          notifications={rows}
          loading={loading}
          emptyTitle={tab === 'archived' ? 'No archived notifications' : 'No notifications found'}
          emptyDescription={
            tab === 'unread'
              ? 'You have read all active notifications.'
              : 'Alerts for tasks, projects, teams, meetings, and chat will appear here.'
          }
          onMarkRead={handleMarkRead}
          onArchive={tab !== 'archived' ? handleArchive : undefined}
          onDelete={handleDelete}
        />

        {total > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/60 px-5 py-3 text-xs text-slate-600">
            <span className="tabular-nums">
              Page {page + 1} of {totalPages} · {total} total
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </button>
              <button
                type="button"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 disabled:opacity-40 cursor-pointer"
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
