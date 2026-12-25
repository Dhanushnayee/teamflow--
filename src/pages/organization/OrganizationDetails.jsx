import { useState } from 'react';
import {
  Building2,
  Calendar,
  ExternalLink,
  Globe,
  Languages,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Users,
} from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  extractApiErrorMessage,
  extractApiFieldErrors,
  updateOrganization,
} from '../../services/organizationService.js';
import {
  formatReadableDate,
  getInitials,
  LANGUAGE_OPTIONS,
} from '../../utils/organizationHelpers.js';
import OrganizationForm from '../../components/organization/OrganizationForm.jsx';

function safeExternalUrl(value) {
  const trimmed = String(value || '').trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return '';
}

function safeLogoUrl(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return '';
}

export default function OrganizationDetails() {
  const {
    activeOrganization,
    loading,
    refreshOrganizations,
    showToast,
  } = useOrganization();

  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const handleSave = async (payload) => {
    if (!activeOrganization) return;
    setSaving(true);
    setError('');
    setFieldErrors({});
    try {
      await updateOrganization(activeOrganization.id, payload);
      await refreshOrganizations(activeOrganization.id);
      setEditOpen(false);
      showToast('Company details updated.');
    } catch (err) {
      setError(extractApiErrorMessage(err, 'Failed to update company details.'));
      setFieldErrors(extractApiFieldErrors(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading && !activeOrganization) {
    return (
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (!activeOrganization) {
    return (
      <div className="mx-auto max-w-4xl rounded-xl border border-slate-200 bg-white p-10 text-center">
        <Building2 className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
        <h1 className="mt-3 text-lg font-semibold text-slate-900">No organization selected</h1>
        <p className="mt-1 text-sm text-slate-500">
          Create or select an organization from the Organization overview page.
        </p>
      </div>
    );
  }

  const websiteHref = safeExternalUrl(activeOrganization.website);
  const logoSrc = safeLogoUrl(activeOrganization.logo);
  const languageLabel =
    LANGUAGE_OPTIONS.find((item) => item.value === activeOrganization.default_language)?.label ||
    activeOrganization.default_language ||
    'English';

  const statusText =
    activeOrganization.status === 'active'
      ? 'Active'
      : activeOrganization.status === 'suspended'
        ? 'Suspended'
        : 'Inactive';

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          {logoSrc ? (
            <img
              src={logoSrc}
              alt={`${activeOrganization.name} logo`}
              width={56}
              height={56}
              decoding="async"
              className="h-14 w-14 shrink-0 rounded-xl border border-slate-200 bg-white object-cover"
            />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-lg font-bold text-white">
              {getInitials(activeOrganization.name)}
            </div>
          )}
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {activeOrganization.name}
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              {activeOrganization.industry || 'Industry not specified'} · Status: {statusText}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setError('');
            setFieldErrors({});
            setEditOpen(true);
          }}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
        >
          <Pencil className="h-4 w-4" aria-hidden="true" />
          Edit Details
        </button>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-semibold text-slate-900">About Organization</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
          {activeOrganization.description || 'No organization description has been added yet.'}
        </p>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">Contact Information</h2>
          <dl className="mt-4 space-y-4 text-sm">
            <div className="flex items-start gap-3">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <div>
                <dt className="text-xs font-medium text-slate-500">Company Email</dt>
                <dd className="mt-0.5 text-slate-900">{activeOrganization.email || '—'}</dd>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Phone className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <div>
                <dt className="text-xs font-medium text-slate-500">Contact Number</dt>
                <dd className="mt-0.5 text-slate-900">{activeOrganization.phone || '—'}</dd>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Globe className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <div>
                <dt className="text-xs font-medium text-slate-500">Website</dt>
                <dd className="mt-0.5">
                  {websiteHref ? (
                    <a
                      href={websiteHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 hover:underline"
                    >
                      {activeOrganization.website}
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  ) : (
                    <span className="text-slate-900">—</span>
                  )}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <div>
                <dt className="text-xs font-medium text-slate-500">Address</dt>
                <dd className="mt-0.5 leading-relaxed text-slate-900">
                  {activeOrganization.address || activeOrganization.location || '—'}
                </dd>
              </div>
            </div>
          </dl>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">Company & Preferences</h2>
          <dl className="mt-4 space-y-4 text-sm">
            <div className="flex items-start gap-3">
              <Users className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <div>
                <dt className="text-xs font-medium text-slate-500">Company Size</dt>
                <dd className="mt-0.5 text-slate-900">
                  {activeOrganization.company_size
                    ? `${activeOrganization.company_size} employees`
                    : '—'}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <div>
                <dt className="text-xs font-medium text-slate-500">Primary Location</dt>
                <dd className="mt-0.5 text-slate-900">{activeOrganization.location || '—'}</dd>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <div>
                <dt className="text-xs font-medium text-slate-500">Created Date & Format</dt>
                <dd className="mt-0.5 text-slate-900">
                  {formatReadableDate(activeOrganization.created_at)} ·{' '}
                  <span className="font-mono text-xs text-slate-600">
                    {activeOrganization.date_format || 'YYYY-MM-DD'}
                  </span>
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Languages className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <div>
                <dt className="text-xs font-medium text-slate-500">Time Zone & Language</dt>
                <dd className="mt-0.5 text-slate-900">
                  {activeOrganization.timezone || 'UTC'} · {languageLabel}
                </dd>
              </div>
            </div>
          </dl>
        </section>
      </div>

      <OrganizationForm
        open={editOpen}
        mode="edit"
        initialValues={activeOrganization}
        submitting={saving}
        serverError={error}
        serverFieldErrors={fieldErrors}
        onSubmit={handleSave}
        onCancel={() => setEditOpen(false)}
      />
    </div>
  );
}
