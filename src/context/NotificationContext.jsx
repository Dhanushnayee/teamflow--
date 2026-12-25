import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  archiveNotification,
  clearReadNotifications,
  deleteNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notificationService.js';
import { useNotificationSocket } from '../hooks/useNotificationSocket.js';
import { mergeNotificationUnique } from '../utils/notificationHelpers.js';
import { useOrganization } from './OrganizationContext.jsx';
import { useAuth } from './AuthContext.jsx';

const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const { isAuthenticated, user } = useAuth();
  const { activeOrgId } = useOrganization();
  const [actorId, setActorId] = useState(null);
  const [recentNotifications, setRecentNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isAuthenticated && user?.membership_id) {
      setActorId(user.membership_id);
      setRecentNotifications([]);
      setUnreadCount(0);
    } else if (!isAuthenticated) {
      setActorId(null);
    }
  }, [isAuthenticated, user?.id, user?.membership_id]);

  const refreshRecent = useCallback(async () => {
    if (!isAuthenticated || !activeOrgId || !actorId) return;
    setLoading(true);
    try {
      const data = await listNotifications(
        { organization: activeOrgId, page_size: 10 },
        actorId
      );
      setRecentNotifications(Array.isArray(data?.results) ? data.results : []);
      setUnreadCount(Number(data?.unread_count) || 0);
    } catch {
      // Keep UI quiet on transient network error
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, activeOrgId, actorId]);

  useEffect(() => {
    if (!isAuthenticated || !actorId) {
      setRecentNotifications([]);
      setUnreadCount(0);
      setLoading(false);
      return;
    }
    refreshRecent();
  }, [isAuthenticated, actorId, refreshRecent]);

  const handleSocketEvent = useCallback((payload) => {
    const { type, data } = payload || {};
    if (type === 'notification.snapshot' || type === 'notification.unread_count') {
      if (typeof data?.unread_count === 'number') {
        setUnreadCount(data.unread_count);
      }
      return;
    }
    if (type === 'notification.created' && data?.notification) {
      setRecentNotifications((prev) =>
        mergeNotificationUnique(prev, data.notification).slice(0, 10)
      );
      if (typeof data.unread_count === 'number') {
        setUnreadCount(data.unread_count);
      }
      return;
    }
    if (type === 'notification.updated') {
      setRecentNotifications((prev) =>
        prev
          .map((item) =>
            item.id === data?.notification_id
              ? {
                  ...item,
                  ...(typeof data.is_read === 'boolean' ? { is_read: data.is_read } : {}),
                  ...(typeof data.is_archived === 'boolean' ? { is_archived: data.is_archived } : {}),
                }
              : item
          )
          .filter((item) => !item.is_archived)
      );
      if (typeof data?.unread_count === 'number') {
        setUnreadCount(data.unread_count);
      }
      return;
    }
    if (type === 'notification.read_all') {
      setRecentNotifications((prev) => prev.map((item) => ({ ...item, is_read: true })));
      setUnreadCount(0);
    }
  }, []);

  useNotificationSocket({
    actorId,
    enabled: Boolean(isAuthenticated && activeOrgId),
    onEvent: handleSocketEvent,
  });

  const markOneRead = useCallback(
    async (notificationId) => {
      const res = await markNotificationRead(notificationId, actorId);
      setRecentNotifications((prev) =>
        prev.map((item) => (item.id === notificationId ? { ...item, is_read: true } : item))
      );
      if (typeof res?.unread_count === 'number') setUnreadCount(res.unread_count);
      return res;
    },
    [actorId]
  );

  const markAllRead = useCallback(async () => {
    const res = await markAllNotificationsRead(actorId);
    setRecentNotifications((prev) => prev.map((item) => ({ ...item, is_read: true })));
    setUnreadCount(0);
    return res;
  }, [actorId]);

  const archiveOne = useCallback(
    async (notificationId) => {
      const res = await archiveNotification(notificationId, actorId);
      setRecentNotifications((prev) => prev.filter((item) => item.id !== notificationId));
      if (typeof res?.unread_count === 'number') setUnreadCount(res.unread_count);
      return res;
    },
    [actorId]
  );

  const deleteOne = useCallback(
    async (notificationId) => {
      await deleteNotification(notificationId, actorId);
      setRecentNotifications((prev) => prev.filter((item) => item.id !== notificationId));
      refreshRecent();
    },
    [actorId, refreshRecent]
  );

  const clearRead = useCallback(async () => {
    const res = await clearReadNotifications(actorId);
    refreshRecent();
    return res;
  }, [actorId, refreshRecent]);

  return (
    <NotificationContext.Provider
      value={{
        actorId,
        setActorId,
        recentNotifications,
        unreadCount,
        loading,
        refreshRecent,
        markOneRead,
        markAllRead,
        archiveOne,
        deleteOne,
        clearRead,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used within a NotificationProvider.');
  }
  return ctx;
}
