import { useEffect, useState } from 'react';
import { Lock, Sparkles } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import SettingsNavigation from '../../components/preferences/SettingsNavigation.jsx';
import PreferenceSection from '../../components/preferences/PreferenceSection.jsx';
import OrganizationLogoUpload from '../../components/preferences/OrganizationLogoUpload.jsx';
import teamflowMark from '../../assets/teamflow-mark.svg';

export default function OrganizationBrandingPage() {
  const { activeOrgId, activeOrganization, showToast } = useOrganization();
  const { orgSettings, refreshOrgSettings, uploadLogo, removeLogo } = usePreferences();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (activeOrgId) {
      refreshOrgSettings(activeOrgId).catch(() => {});
    }
  }, [activeOrgId, refreshOrgSettings]);

  const canEdit = Boolean(orgSettings?.can_edit);
  const orgName = orgSettings?.name || activeOrganization?.name || 'TeamFlow';

  const handleUpload = async (file) => {
    setBusy(true);
    try {
      await uploadLogo(activeOrgId, file);
      showToast('Organization logo updated.');
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to upload organization logo.'), 'error');
      throw err;
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    setBusy(true);
    try {
      await removeLogo(activeOrgId);
      showToast('Organization logo removed.');
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Unable to remove organization logo.'), 'error');
      throw err;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <SettingsNavigation />

      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Organization Branding
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage your organization logo displayed in the TeamFlow navigation shell.
        </p>
      </div>

      {!canEdit && orgSettings ? (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            Only organization administrators can upload or remove organization branding assets.
          </p>
        </div>
      ) : null}

      <PreferenceSection
        title="Organization Logo"
        description="Replaces the default TeamFlow mark in the sidebar for your organization."
        icon={Sparkles}
      >
        <div className="space-y-6">
          <OrganizationLogoUpload
            orgName={orgName}
            logoUrl={orgSettings?.logo_url}
            canEdit={canEdit}
            busy={busy}
            onUpload={handleUpload}
            onRemove={handleRemove}
          />

          <div className="border-t border-slate-100 pt-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
              Sidebar Header Preview
            </p>
            <div className="inline-flex items-center gap-3 rounded-xl bg-[#0F172A] px-4 py-3 text-white shadow-sm">
              <img
                src={orgSettings?.logo_url || teamflowMark}
                alt={`${orgName} preview`}
                className="h-8 w-8 rounded-lg object-cover ring-1 ring-white/15 bg-white/5"
              />
              <span className="font-display text-base font-bold tracking-tight">
                {orgName}
              </span>
            </div>
          </div>
        </div>
      </PreferenceSection>
    </div>
  );
}
