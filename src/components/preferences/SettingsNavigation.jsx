import { Link, useLocation } from 'react-router-dom';
import {
  Bell,
  Building2,
  Palette,
  Shield,
  SlidersHorizontal,
  Sparkles,
  UserCircle,
} from 'lucide-react';

const SETTINGS_LINKS = [
  { label: 'My Profile', path: '/profile', icon: UserCircle, group: 'profile' },
  { label: 'Personal', path: '/settings/personal', icon: SlidersHorizontal, group: 'settings' },
  { label: 'Appearance', path: '/settings/appearance', icon: Palette, group: 'settings' },
  { label: 'Notifications', path: '/settings/notifications', icon: Bell, group: 'settings' },
  { label: 'Workspace', path: '/settings/workspace', icon: Building2, group: 'settings' },
  { label: 'Branding', path: '/settings/branding', icon: Sparkles, group: 'settings' },
  { label: 'Account', path: '/settings/account', icon: Shield, group: 'settings' },
];

export default function SettingsNavigation() {
  const { pathname } = useLocation();
  const normalized = pathname !== '/' ? pathname.replace(/\/+$/, '') : '/';

  return (
    <nav
      aria-label="Settings sections"
      className="flex items-center gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1.5"
    >
      {SETTINGS_LINKS.map((item) => {
        const Icon = item.icon;
        const isActive =
          normalized === item.path ||
          (item.path === '/settings/personal' && normalized === '/settings') ||
          (item.path === '/profile' && normalized === '/profile/edit');

        return (
          <Link
            key={item.path}
            to={item.path}
            aria-current={isActive ? 'page' : undefined}
            className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
              isActive
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
