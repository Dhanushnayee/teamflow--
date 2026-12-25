import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { useNotifications } from '../../context/NotificationContext.jsx';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import {
  getNotificationPreferences,
  updateNotificationPreferences,
} from '../../services/notificationService.js';
import NotificationPreferences from '../../components/notifications/NotificationPreferences.jsx';

export default function NotificationSettingsPage() {
  const { showToast } = useOrganization();
  const { actorId } = useNotifications();
  const [preferences, setPreferences] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingCategory, setSavingCategory] = useState(null);
  const [error, setError] = useState('');

  const fetchPrefs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getNotificationPreferences(actorId);
      setPreferences(Array.isArray(data?.results) ? data.results : []);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load notification preferences.'));
    } finally {
      setLoading(false);
    }
  }, [actorId]);

  useEffect(() => {
    fetchPrefs();
  }, [fetchPrefs]);

  const handleToggle = async (category, patch) => {
    setSavingCategory(category);
    try {
      const data = await updateNotificationPreferences({ category, ...patch }, actorId);
      setPreferences(Array.isArray(data?.results) ? data.results : []);
      showToast('Notification preference updated.');
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to update preference.'), 'error');
    } finally {
      setSavingCategory(null);
    }
  };

  return (
    <div className="mx-auto max-w-[820px] space-y-4">
      <div>
        <Link
          to="/notifications"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-2"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Notifications
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Notification Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Choose which in-app and email alerts you receive for each TeamFlow module.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-80 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : (
        <NotificationPreferences
          preferences={preferences}
          savingCategory={savingCategory}
          onToggle={handleToggle}
        />
      )}
    </div>
  );
}
