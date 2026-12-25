import { useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from '../sidebar/Sidebar.jsx';
import Topbar from './Topbar.jsx';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  buildRoleNavigation,
  findRouteByPath,
  getDefaultOpenGroups,
  getGroupIdForPath,
} from '../../utils/navigationConfig.js';

const SIDEBAR_STORAGE_KEY = 'teamflow.sidebar.collapsed';

function readInitialCollapsed() {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export default function AppLayout() {
  const { pathname } = useLocation();
  const { activeRole, user, permissions } = useAuth();
  const { preferences, saveAppearance } = usePreferences();
  const [isCollapsed, setIsCollapsed] = useState(readInitialCollapsed);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState(getDefaultOpenGroups);

  // Sync sidebar collapsed state from server-backed preferences
  useEffect(() => {
    if (typeof preferences?.sidebar_collapsed === 'boolean') {
      setIsCollapsed(preferences.sidebar_collapsed);
    }
  }, [preferences?.sidebar_collapsed]);

  const roleGroups = useMemo(
    () => buildRoleNavigation({ role: activeRole || user?.role || 'employee', permissions }),
    [activeRole, user?.role, permissions]
  );

  const currentRoute = useMemo(
    () => findRouteByPath(pathname, roleGroups),
    [pathname, roleGroups]
  );

  // Auto-expand the group containing the active route when navigating
  useEffect(() => {
    const activeGroupId = getGroupIdForPath(pathname);
    if (activeGroupId) {
      setOpenGroups((prev) =>
        prev[activeGroupId] ? prev : { ...prev, [activeGroupId]: true }
      );
    }
    setIsMobileOpen(false);
  }, [pathname]);

  // Close mobile sidebar drawer on Escape
  useEffect(() => {
    if (!isMobileOpen) {
      return undefined;
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsMobileOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isMobileOpen]);

  const handleToggleCollapse = useCallback(() => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors in restricted contexts
      }
      saveAppearance({ sidebar_collapsed: next }).catch(() => {
        // Ignore transient sync errors; local preference remains applied
      });
      return next;
    });
  }, [saveAppearance]);

  const handleOpenMobile = useCallback(() => {
    setIsMobileOpen(true);
  }, []);

  const handleCloseMobile = useCallback(() => {
    setIsMobileOpen(false);
  }, []);

  const handleToggleGroup = useCallback((groupId) => {
    setOpenGroups((prev) => ({
      ...prev,
      [groupId]: !prev[groupId],
    }));
  }, []);

  const isFullHeightChat =
    pathname === '/messages' ||
    pathname.startsWith('/messages/') ||
    pathname === '/discussions' ||
    /^\/whiteboards\/\d+\/?$/.test(pathname);

  return (
    <div
      className={
        isFullHeightChat
          ? 'app-shell-fixed flex h-screen w-full overflow-hidden bg-slate-50 text-slate-900'
          : 'flex min-h-screen w-full bg-slate-50 text-slate-900'
      }
    >
      <Sidebar
        isCollapsed={isCollapsed}
        isMobileOpen={isMobileOpen}
        openGroups={openGroups}
        onToggleCollapse={handleToggleCollapse}
        onCloseMobile={handleCloseMobile}
        onToggleGroup={handleToggleGroup}
      />

      <div
        className={
          isFullHeightChat
            ? 'flex min-w-0 flex-1 flex-col h-full overflow-hidden'
            : 'flex min-w-0 flex-1 flex-col min-h-screen'
        }
      >
        <Topbar
          currentRoute={currentRoute}
          isCollapsed={isCollapsed}
          onToggleDesktopSidebar={handleToggleCollapse}
          onOpenMobileSidebar={handleOpenMobile}
        />

        {isFullHeightChat ? (
          <main
            data-testid="main-scroll-area"
            className="flex min-h-0 flex-1 overflow-hidden"
          >
            <Outlet />
          </main>
        ) : (
          <main
            data-testid="main-scroll-area"
            className="flex-1 min-w-0 px-4 py-6 sm:px-6 sm:py-8 lg:px-8"
          >
            <div className="mx-auto w-full max-w-7xl">
              <Outlet />
            </div>
          </main>
        )}
      </div>
    </div>
  );
}
