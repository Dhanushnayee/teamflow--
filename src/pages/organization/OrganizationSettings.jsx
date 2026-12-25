import { useState } from 'react';
import { Building2 } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  extractApiErrorMessage,
  extractApiFieldErrors,
  updateOrganization,
} from '../../services/organizationService.js';
import OrganizationSettingsForm from '../../components/organization/OrganizationSettingsForm.jsx';

export default function OrganizationSettings() {
  const { activeOrganization, loading, refreshOrganizations, showToast } =
    useOrganization();

  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState('');
  const [serverFieldErrors, setServerFieldErrors] = useState({});

  const handleSave = async (payload) => {
    if (!activeOrganization) return;
    setSaving(true);
    setServerError('');
    setServerFieldErrors({});
    try {
      await updateOrganization(activeOrganization.id, payload);
      await refreshOrganizations(activeOrganization.id);
      showToast('Organization settings saved.');
    } catch (err) {
      setServerError(
        extractApiErrorMessage(err, 'Could not save organization settings.')
      );
      setServerFieldErrors(extractApiFieldErrors(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Organization Settings
        </h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Configure general profile fields, company details, and workspace preferences
          {activeOrganization ? ` for ${activeOrganization.name}` : ''}.
        </p>
      </div>

      {loading && !activeOrganization ? (
        <div className="space-y-4">
          <div className="h-56 animate-pulse rounded-xl border border-slate-200 bg-white" />
          <div className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white" />
        </div>
      ) : !activeOrganization ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <Building2 className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
          <h2 className="mt-3 text-lg font-semibold text-slate-900">
            No organization selected
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Select or create an organization first to edit its settings.
          </p>
        </div>
      ) : (
        <OrganizationSettingsForm
          organization={activeOrganization}
          saving={saving}
          serverError={serverError}
          serverFieldErrors={serverFieldErrors}
          onSave={handleSave}
        />
      )}
    </div>
  );
}
