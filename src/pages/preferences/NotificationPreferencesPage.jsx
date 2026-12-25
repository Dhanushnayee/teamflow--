import SettingsNavigation from '../../components/preferences/SettingsNavigation.jsx';
import NotificationSettings from '../../components/preferences/NotificationSettings.jsx';

export default function NotificationPreferencesPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <SettingsNavigation />

      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Notification Preferences
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Choose which in-app and email alerts you receive across TeamFlow modules. Reuses the
          centralized notification preference system from Phase 10.
        </p>
      </div>

      <NotificationSettings />
    </div>
  );
}
