import { ShieldCheck, UserCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import { ROLE_LABELS } from '../../utils/authHelpers.js';
import SettingsNavigation from '../../components/preferences/SettingsNavigation.jsx';
import PreferenceSection from '../../components/preferences/PreferenceSection.jsx';
import SessionSecurityPanel from '../../components/auth/SessionSecurityPanel.jsx';

export default function AccountSettingsPage() {
  const { user } = useAuth();
  const { profile } = usePreferences();

  const displayName = user?.full_name || profile?.full_name || 'TeamFlow User';
  const displayEmail = user?.email || profile?.email || '—';
  const displayRole =
    ROLE_LABELS[user?.role] || user?.role_label || profile?.role_label || 'Employee';
  const orgName =
    user?.organization_name || profile?.organization_name || 'TeamFlow Technologies';

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <SettingsNavigation />

      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Account &amp; Security
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage your password, email verification, active device sessions, and account lifecycle.
        </p>
      </div>

      <PreferenceSection
        title="Authenticated Account"
        description="Your session uses an in-memory access token paired with a rotated HttpOnly refresh cookie."
        icon={UserCheck}
      >
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="space-y-0.5 min-w-0">
            <p className="text-sm font-semibold text-slate-900 truncate">{displayName}</p>
            <p className="text-xs text-slate-500 truncate">
              {displayEmail} · @{user?.username || 'user'}
            </p>
            <p className="text-xs text-slate-600">
              {displayRole} · {orgName}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            {user?.is_demo ? 'Demo session active' : 'Protected session'}
          </span>
        </div>
      </PreferenceSection>

      <SessionSecurityPanel />
    </div>
  );
}
