import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  Sun,
  UserCircle,
  ChevronRight,
} from 'lucide-react';
import {
  PLACEHOLDER_USER,
  getNavTierBadgeLabel,
  normalizeNavRoleTier,
} from '../../utils/navigationConfig.js';
import { ROLE_LABELS } from '../../utils/authHelpers.js';
import { getInitials } from '../../utils/preferencesHelpers.js';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import NotificationBell from '../notifications/NotificationBell.jsx';
import GlobalSearchBar from '../search/GlobalSearchBar.jsx';

export default function Topbar({
  currentRoute,
  isCollapsed,
  onToggleDesktopSidebar,
  onOpenMobileSidebar,
}) {
  const navigate = useNavigate();
  const { user, activeRole, activeMembership, logout } = useAuth();
  const { activeOrganization } = useOrganization();
  const { profile, effectiveTheme, saveAppearance } = usePreferences();
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);

  const effectiveRole = activeRole || user?.role || 'employee';
  const roleTier = normalizeNavRoleTier(effectiveRole);
  const roleBadgeLabel = getNavTierBadgeLabel(effectiveRole);
  const displayName = user?.full_name || profile?.full_name || PLACEHOLDER_USER.name;
  const displayEmail = user?.email || profile?.email || '';
  const displayRole =
    ROLE_LABELS[effectiveRole] || user?.role_label || profile?.role_label || PLACEHOLDER_USER.role;
  const activeOrgName =
    activeOrganization?.name ||
    activeMembership?.organization_name ||
    user?.organization_name ||
    '';
  const displayInitials = getInitials(displayName);
  const avatarUrl = profile?.avatar_url || user?.avatar_url || null;

  const handleSignOut = async () => {
    setProfileOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setProfileOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleQuickThemeToggle = () => {
    const nextTheme = effectiveTheme === 'dark' ? 'light' : 'dark';
    saveAppearance({ theme: nextTheme }).catch(() => {});
  };

  const breadcrumbGroup = currentRoute?.groupLabel || 'TeamFlow';
  const breadcrumbTitle = currentRoute?.label || 'Page Not Found';

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          aria-label="Open navigation menu"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors lg:hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={onToggleDesktopSidebar}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          {isCollapsed ? (
            <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="h-[18px] w-[18px]" aria-hidden="true" />
          )}
        </button>

        <div className="hidden lg:block h-5 w-px bg-slate-200 shrink-0" aria-hidden="true" />

        <nav
          aria-label="Breadcrumb"
          className="flex min-w-0 items-center gap-1.5 text-sm"
        >
          <span className="hidden sm:inline truncate text-slate-500 whitespace-nowrap">
            {breadcrumbGroup}
          </span>
          <ChevronRight
            className="hidden sm:inline h-3.5 w-3.5 shrink-0 text-slate-400"
            aria-hidden="true"
          />
          <span className="truncate font-display font-semibold text-slate-900 whitespace-nowrap">
            {breadcrumbTitle}
          </span>
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        {user?.is_demo ? (
          <span
            data-testid="demo-session-badge"
            title="You are exploring an isolated TeamFlow Demo Workspace with sample data."
            className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 whitespace-nowrap"
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
            <span className="hidden sm:inline">Demo Mode · {roleBadgeLabel}</span>
            <span className="sm:hidden">Demo</span>
          </span>
        ) : null}

        <GlobalSearchBar />

        <button
          type="button"
          onClick={handleQuickThemeToggle}
          aria-label={effectiveTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={effectiveTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          {effectiveTheme === 'dark' ? (
            <Sun className="h-[18px] w-[18px]" aria-hidden="true" />
          ) : (
            <Moon className="h-[18px] w-[18px]" aria-hidden="true" />
          )}
        </button>

        <NotificationBell onOpenDropdown={() => setProfileOpen(false)} />

        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => {
              setProfileOpen((prev) => !prev);
            }}
            aria-label={`Account menu for ${displayName}`}
            aria-expanded={profileOpen}
            aria-haspopup="menu"
            className="inline-flex h-10 items-center gap-2.5 rounded-lg pl-1 pr-2 hover:bg-slate-100 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-xs font-semibold text-white">
              {avatarUrl ? (
                <img src={avatarUrl} alt={displayName} loading="lazy" decoding="async" className="h-full w-full object-cover" />
              ) : (
                displayInitials
              )}
            </span>
            <span className="hidden sm:block text-left leading-tight">
              <span className="block text-sm font-medium text-slate-900 whitespace-nowrap">
                {displayName}
              </span>
            </span>
          </button>

          {profileOpen ? (
            <div
              role="menu"
              aria-label="User profile menu"
              className="absolute right-0 top-[calc(100%+8px)] z-40 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
            >
              <div className="border-b border-slate-100 px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {displayName}
                  </p>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                      roleTier === 'admin'
                        ? 'bg-indigo-50 text-indigo-700'
                        : roleTier === 'manager'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-sky-50 text-sky-700'
                    }`}
                  >
                    {roleBadgeLabel}
                  </span>
                </div>
                <p className="truncate text-xs text-slate-500">
                  {displayRole}
                </p>
                {activeOrgName ? (
                  <p className="truncate text-[11px] font-medium text-slate-600 mt-0.5">
                    {activeOrgName}
                  </p>
                ) : null}
                {displayEmail ? (
                  <p className="truncate text-[11px] text-slate-400 mt-0.5">
                    {displayEmail}
                  </p>
                ) : null}
              </div>
              <div className="mt-1 flex flex-col gap-0.5">
                <Link
                  role="menuitem"
                  to="/profile"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                >
                  <UserCircle className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  <span>My Profile</span>
                </Link>
                <Link
                  role="menuitem"
                  to="/settings/account"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                >
                  <ShieldCheck className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  <span>Security &amp; Sessions</span>
                </Link>
                <Link
                  role="menuitem"
                  to="/settings/personal"
                  onClick={() => setProfileOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                >
                  <Settings className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  <span>Settings</span>
                </Link>
                <div className="my-1 border-t border-slate-100" />
                <button
                  role="menuitem"
                  type="button"
                  onClick={handleSignOut}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
