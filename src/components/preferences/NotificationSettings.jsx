import { useCallback, useEffect, useState } from 'react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { useNotifications } from '../../context/NotificationContext.jsx';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import {
  getNotificationPreferences,
  updateNotificationPreferences,
} from '../../services/notificationService.js';
import NotificationPreferences from '../notifications/NotificationPreferences.jsx';

/**
 * Reuses the existing Phase 10 NotificationPreference model, service, and UI
 * so there is no duplicate notification preference system.
 */
export default function NotificationSettings() {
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

  if (error) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
        {error}
      </div>
    );
  }

  if (loading) {
    return <div className="h-72 rounded-xl border border-slate-200 bg-white animate-pulse" />;
  }

  return (
    <NotificationPreferences
      preferences={preferences}
      savingCategory={savingCategory}
      onToggle={handleToggle}
    />
  );
}
