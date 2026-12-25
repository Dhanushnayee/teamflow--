import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Building2,
  ChevronsLeft,
  ChevronsRight,
  LogOut,
  Settings,
  ShieldCheck,
  UserCircle,
  X,
} from 'lucide-react';
import SidebarGroup from './SidebarGroup.jsx';
import {
  PLACEHOLDER_USER,
  buildRoleNavigation,
  getNavTierBadgeLabel,
  normalizeNavRoleTier,
} from '../../utils/navigationConfig.js';
import { ROLE_LABELS } from '../../utils/authHelpers.js';
import { getInitials } from '../../utils/preferencesHelpers.js';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import teamflowMark from '../../assets/teamflow-mark.svg';

const ROLE_BADGE_STYLES = {
  admin: 'bg-indigo-500/20 text-indigo-200 ring-1 ring-inset ring-indigo-400/35',
  manager: 'bg-emerald-500/20 text-emerald-200 ring-1 ring-inset ring-emerald-400/35',
  employee: 'bg-sky-500/20 text-sky-200 ring-1 ring-inset ring-sky-400/35',
};

export default function Sidebar({
  isCollapsed,
  isMobileOpen,
  openGroups,
  onToggleCollapse,
  onCloseMobile,
  onToggleGroup,
}) {
  const navigate = useNavigate();
  const { user, activeRole, activeMembership, permissions, logout } = useAuth();
  const { activeOrganization, organizations, setActiveOrgId } = useOrganization();
  const { profile, orgSettings } = usePreferences();
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileRef = useRef(null);

  const effectiveRole = activeRole || user?.role || 'employee';
  const roleTier = normalizeNavRoleTier(effectiveRole);
  const roleBadgeLabel = getNavTierBadgeLabel(effectiveRole);
  const visibleGroups = useMemo(
    () => buildRoleNavigation({ role: effectiveRole, permissions }),
    [effectiveRole, permissions]
  );

  const displayName = user?.full_name || profile?.full_name || PLACEHOLDER_USER.name;
  const displayEmail = user?.email || profile?.email || PLACEHOLDER_USER.email;
  const displayRole =
    ROLE_LABELS[effectiveRole] || user?.role_label || profile?.role_label || PLACEHOLDER_USER.role;
  const activeOrgName =
    activeOrganization?.name ||
    activeMembership?.organization_name ||
    user?.organization_name ||
    'TeamFlow Workspace';
  const displayInitials = getInitials(displayName);
  const avatarUrl = profile?.avatar_url || user?.avatar_url || null;
  const brandLogo = orgSettings?.logo_url || teamflowMark;

  const homePath = roleTier === 'employee' ? '/workspace' : '/';

  const handleSignOut = async () => {
    setProfileMenuOpen(false);
    if (isMobileOpen) onCloseMobile();
    await logout();
    navigate('/login', { replace: true });
  };

  useEffect(() => {
    if (!profileMenuOpen) {
      return undefined;
    }

    const handleClickOutside = (event) => {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileMenuOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setProfileMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileMenuOpen]);

  const handleItemNavigate = () => {
    setProfileMenuOpen(false);
    if (isMobileOpen) {
      onCloseMobile();
    }
  };

  return (
    <>
      {isMobileOpen ? (
        <div
          aria-hidden="true"
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden"
        />
      ) : null}

      <aside
        aria-label="Primary navigation"
        className={[
          'sidebar-shell fixed inset-y-0 left-0 z-50 flex min-h-0 flex-col border-r border-slate-800/90 bg-[#0F172A] text-slate-200 transition-[transform,width] duration-200 ease-out lg:sticky lg:top-0 lg:bottom-auto lg:z-30 lg:self-start lg:translate-x-0 shrink-0',
          isMobileOpen ? 'translate-x-0 w-[264px]' : '-translate-x-full w-[264px]',
          isCollapsed ? 'lg:w-[72px]' : 'lg:w-[264px]',
        ].join(' ')}
      >
        <div
          className={`flex h-16 shrink-0 items-center border-b border-slate-800/90 ${
            isCollapsed && !isMobileOpen ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <Link
            to={homePath}
            onClick={handleItemNavigate}
            className="flex items-center gap-2.5 min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            aria-label="TeamFlow home"
          >
            <img
              src={brandLogo}
              alt=""
              width={32}
              height={32}
              className="h-8 w-8 shrink-0 rounded-lg object-cover ring-1 ring-white/10"
            />
            {!isCollapsed || isMobileOpen ? (
              <span className="font-display text-[17px] font-bold tracking-tight text-white whitespace-nowrap truncate">
                TeamFlow
              </span>
            ) : null}
          </Link>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/[0.08] hover:text-white transition-colors lg:hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>

          {!isCollapsed && !isMobileOpen ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <ChevronsLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {!isCollapsed || isMobileOpen ? (
          <div className="shrink-0 border-b border-slate-800/80 px-4 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2 text-xs text-slate-300">
                <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <span className="truncate font-medium" title={activeOrgName}>
                  {activeOrgName}
                </span>
              </div>
              <span
                data-testid="sidebar-role-badge"
                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                  ROLE_BADGE_STYLES[roleTier] || ROLE_BADGE_STYLES.employee
                }`}
              >
                {roleBadgeLabel}
              </span>
            </div>
          </div>
        ) : null}

        <nav
          data-testid="sidebar-nav"
          aria-label="Workspace modules"
          className="sidebar-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 pt-4 pb-6"
        >
          {isCollapsed && !isMobileOpen ? (
            <div className="mb-3 flex justify-center">
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Expand sidebar"
                title="Expand sidebar"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/[0.08] hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <ChevronsRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          {visibleGroups.map((group, index) => (
            <SidebarGroup
              key={group.id}
              group={group}
              isFirst={index === 0}
              isOpen={Boolean(openGroups[group.id])}
              isCollapsed={isCollapsed && !isMobileOpen}
              onToggleGroup={onToggleGroup}
              onNavigate={handleItemNavigate}
            />
          ))}
        </nav>

        <div
          ref={profileRef}
          className="relative mt-auto shrink-0 border-t border-slate-800/90 p-3"
        >
          {profileMenuOpen ? (
            <div
              role="menu"
              aria-label="Account shortcuts"
              className={[
                'absolute z-[60] rounded-xl border border-slate-700 bg-slate-900 p-1.5 shadow-xl',
                isCollapsed && !isMobileOpen
                  ? 'bottom-3 left-[calc(100%+10px)] w-56'
                  : 'bottom-[calc(100%+8px)] left-3 right-3',
              ].join(' ')}
            >
              <div className="border-b border-slate-800 px-3 py-2">
                <p className="truncate text-xs font-semibold text-white">
                  {displayName}
                </p>
                <p className="truncate text-[11px] text-slate-400">
                  {displayEmail}
                </p>
                <p className="mt-1 truncate text-[11px] text-slate-300">
                  {activeOrgName} · {displayRole}
                </p>
              </div>
              {organizations.length > 1 ? (
                <div className="border-b border-slate-800 px-2 py-2">
                  <label htmlFor="sidebar-org-switch" className="block px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Switch Organization
                  </label>
                  <select
                    id="sidebar-org-switch"
                    value={activeOrganization?.id || ''}
                    onChange={(e) => {
                      const nextId = Number(e.target.value);
                      if (Number.isInteger(nextId) && nextId > 0) {
                        setActiveOrgId(nextId);
                      }
                    }}
                    className="mt-1 w-full rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-xs text-white focus:border-blue-500 focus:outline-none"
                  >
                    {organizations.map((org) => (
                      <option key={org.id} value={org.id}>
                        {org.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              <div className="mt-1 flex flex-col gap-0.5">
                <Link
                  role="menuitem"
                  to="/profile"
                  onClick={handleItemNavigate}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.08] hover:text-white transition-colors"
                >
                  <UserCircle className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  <span>My Profile</span>
                </Link>
                <Link
                  role="menuitem"
                  to="/settings/account"
                  onClick={handleItemNavigate}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.08] hover:text-white transition-colors"
                >
                  <ShieldCheck className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  <span>Security &amp; Sessions</span>
                </Link>
                <Link
                  role="menuitem"
                  to="/settings/personal"
                  onClick={handleItemNavigate}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.08] hover:text-white transition-colors"
                >
                  <Settings className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  <span>Settings</span>
                </Link>
                <div className="my-1 border-t border-slate-800" />
                <button
                  role="menuitem"
                  type="button"
                  onClick={handleSignOut}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 transition-colors cursor-pointer"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => setProfileMenuOpen((prev) => !prev)}
            aria-expanded={profileMenuOpen}
            aria-haspopup="menu"
            aria-label={`Open profile menu for ${displayName}`}
            className={[
              'flex w-full items-center rounded-lg p-1.5 text-left transition-colors hover:bg-white/[0.06] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500',
              isCollapsed && !isMobileOpen ? 'justify-center' : 'gap-3',
            ].join(' ')}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 text-xs font-semibold text-white">
              {avatarUrl ? (
                <img src={avatarUrl} alt={displayName} loading="lazy" decoding="async" className="h-full w-full object-cover" />
              ) : (
                displayInitials
              )}
            </span>
            {!isCollapsed || isMobileOpen ? (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-white">
                  {displayName}
                </span>
                <span className="block truncate text-xs text-slate-400">
                  {displayRole}
                </span>
              </span>
            ) : null}
          </button>
        </div>
      </aside>
    </>
  );
}
