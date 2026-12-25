import { useCallback, useEffect, useState } from 'react';
import { Building2 } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import SettingsNavigation from '../../components/preferences/SettingsNavigation.jsx';
import PreferenceSection from '../../components/preferences/PreferenceSection.jsx';
import WorkspaceSettingsForm from '../../components/preferences/WorkspaceSettingsForm.jsx';

export default function WorkspaceSettingsPage() {
  const { activeOrgId, showToast, refreshOrganizations } = useOrganization();
  const { orgSettings, refreshOrgSettings, saveOrgSettings } = usePreferences();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!activeOrgId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      await refreshOrgSettings(activeOrgId);
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to load workspace settings.'));
    } finally {
      setLoading(false);
    }
  }, [activeOrgId, refreshOrgSettings]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (payload) => {
    setSaving(true);
    try {
      await saveOrgSettings(activeOrgId, payload);
      await refreshOrganizations();
      showToast('Workspace settings saved.');
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to update workspace settings.'), 'error');
      throw err;
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <SettingsNavigation />

      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Workspace Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Configure organization details, working days and hours, week start day, and default
          workspace preferences.
        </p>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      <PreferenceSection
        title="Organization Configuration"
        description="Administrators can edit all fields below; other roles see read-only workspace defaults."
        icon={Building2}
      >
        {loading && !orgSettings ? (
          <div className="h-80 rounded-lg bg-slate-100 animate-pulse" />
        ) : (
          <WorkspaceSettingsForm
            settings={orgSettings}
            saving={saving}
            onSave={handleSave}
          />
        )}
      </PreferenceSection>
    </div>
  );
}
