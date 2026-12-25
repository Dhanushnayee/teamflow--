import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  COMPANY_SIZE_OPTIONS,
  DATE_FORMAT_OPTIONS,
  LANGUAGE_OPTIONS,
  ORGANIZATION_STATUS_OPTIONS,
  TIMEZONE_OPTIONS,
  validateOrganizationForm,
} from '../../utils/organizationHelpers.js';

const EMPTY_FORM = {
  name: '',
  description: '',
  logo: '',
  industry: '',
  company_size: '11-50',
  location: '',
  email: '',
  phone: '',
  website: '',
  address: '',
  timezone: 'UTC',
  date_format: 'YYYY-MM-DD',
  default_language: 'en',
  status: 'active',
};

function mapInitialValues(initialValues) {
  if (!initialValues) return { ...EMPTY_FORM };
  return {
    name: initialValues.name || '',
    description: initialValues.description || '',
    logo: initialValues.logo || '',
    industry: initialValues.industry || '',
    company_size: initialValues.company_size || '11-50',
    location: initialValues.location || '',
    email: initialValues.email || '',
    phone: initialValues.phone || '',
    website: initialValues.website || '',
    address: initialValues.address || '',
    timezone: initialValues.timezone || 'UTC',
    date_format: initialValues.date_format || 'YYYY-MM-DD',
    default_language: initialValues.default_language || 'en',
    status: initialValues.status || 'active',
  };
}

export default function OrganizationForm({
  open,
  mode = 'create',
  initialValues = null,
  submitting = false,
  serverError = '',
  serverFieldErrors = {},
  onSubmit,
  onCancel,
}) {
  const [values, setValues] = useState(() => mapInitialValues(initialValues));
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (open) {
      setValues(mapInitialValues(initialValues));
      setErrors({});
    }
  }, [open, initialValues]);

  useEffect(() => {
    if (serverFieldErrors && Object.keys(serverFieldErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...serverFieldErrors }));
    }
  }, [serverFieldErrors]);

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !submitting) {
        onCancel?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, submitting, onCancel]);

  if (!open) return null;

  const handleChange = (field) => (event) => {
    const nextValue = event.target.value;
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const validationErrors = validateOrganizationForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    onSubmit?.(values);
  };

  const inputClass = (field) =>
    `mt-1.5 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 ${
      errors[field]
        ? 'border-rose-400 focus:border-rose-500'
        : 'border-slate-200 focus:border-blue-500'
    }`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onCancel?.();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="org-form-title"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="org-form-title" className="text-lg font-semibold text-slate-900">
              {mode === 'edit' ? 'Edit Organization' : 'Create Organization'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {mode === 'edit'
                ? 'Update company details, contact channels, and preferences.'
                : 'Add a new organization workspace to TeamFlow.'}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden" noValidate>
          <div className="main-scroll flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {serverError ? (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
              >
                {serverError}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="org-name" className="block text-sm font-medium text-slate-700">
                  Organization Name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="org-name"
                  type="text"
                  value={values.name}
                  onChange={handleChange('name')}
                  placeholder="e.g. Acme Cloud Systems"
                  className={inputClass('name')}
                />
                {errors.name ? <p className="mt-1 text-xs text-rose-600">{errors.name}</p> : null}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="org-description" className="block text-sm font-medium text-slate-700">
                  Description
                </label>
                <textarea
                  id="org-description"
                  rows={3}
                  value={values.description}
                  onChange={handleChange('description')}
                  placeholder="Brief overview of your organization and mission."
                  className={inputClass('description')}
                />
              </div>

              <div>
                <label htmlFor="org-email" className="block text-sm font-medium text-slate-700">
                  Company Email <span className="text-rose-500">*</span>
                </label>
                <input
                  id="org-email"
                  type="email"
                  value={values.email}
                  onChange={handleChange('email')}
                  placeholder="operations@company.com"
                  className={inputClass('email')}
                />
                {errors.email ? <p className="mt-1 text-xs text-rose-600">{errors.email}</p> : null}
              </div>

              <div>
                <label htmlFor="org-phone" className="block text-sm font-medium text-slate-700">
                  Contact Number
                </label>
                <input
                  id="org-phone"
                  type="text"
                  value={values.phone}
                  onChange={handleChange('phone')}
                  placeholder="+91 40 4800 2200"
                  className={inputClass('phone')}
                />
              </div>

              <div>
                <label htmlFor="org-website" className="block text-sm font-medium text-slate-700">
                  Website
                </label>
                <input
                  id="org-website"
                  type="url"
                  value={values.website}
                  onChange={handleChange('website')}
                  placeholder="https://company.com"
                  className={inputClass('website')}
                />
                {errors.website ? (
                  <p className="mt-1 text-xs text-rose-600">{errors.website}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="org-logo" className="block text-sm font-medium text-slate-700">
                  Logo URL
                </label>
                <input
                  id="org-logo"
                  type="text"
                  value={values.logo}
                  onChange={handleChange('logo')}
                  placeholder="https://company.com/logo.png"
                  className={inputClass('logo')}
                />
                {errors.logo ? <p className="mt-1 text-xs text-rose-600">{errors.logo}</p> : null}
              </div>

              <div>
                <label htmlFor="org-industry" className="block text-sm font-medium text-slate-700">
                  Industry
                </label>
                <input
                  id="org-industry"
                  type="text"
                  value={values.industry}
                  onChange={handleChange('industry')}
                  placeholder="Software & SaaS"
                  className={inputClass('industry')}
                />
              </div>

              <div>
                <label htmlFor="org-size" className="block text-sm font-medium text-slate-700">
                  Company Size
                </label>
                <select
                  id="org-size"
                  value={values.company_size}
                  onChange={handleChange('company_size')}
                  className={inputClass('company_size')}
                >
                  {COMPANY_SIZE_OPTIONS.map((size) => (
                    <option key={size} value={size}>
                      {size} employees
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="org-location" className="block text-sm font-medium text-slate-700">
                  Location
                </label>
                <input
                  id="org-location"
                  type="text"
                  value={values.location}
                  onChange={handleChange('location')}
                  placeholder="Hyderabad, India"
                  className={inputClass('location')}
                />
              </div>

              <div>
                <label htmlFor="org-status" className="block text-sm font-medium text-slate-700">
                  Status
                </label>
                <select
                  id="org-status"
                  value={values.status}
                  onChange={handleChange('status')}
                  className={inputClass('status')}
                >
                  {ORGANIZATION_STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="org-address" className="block text-sm font-medium text-slate-700">
                  Company Address
                </label>
                <textarea
                  id="org-address"
                  rows={2}
                  value={values.address}
                  onChange={handleChange('address')}
                  placeholder="Street, suite, city, state, postal code"
                  className={inputClass('address')}
                />
              </div>

              <div>
                <label htmlFor="org-timezone" className="block text-sm font-medium text-slate-700">
                  Time Zone
                </label>
                <select
                  id="org-timezone"
                  value={values.timezone}
                  onChange={handleChange('timezone')}
                  className={inputClass('timezone')}
                >
                  {TIMEZONE_OPTIONS.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="org-date-format" className="block text-sm font-medium text-slate-700">
                  Date Format
                </label>
                <select
                  id="org-date-format"
                  value={values.date_format}
                  onChange={handleChange('date_format')}
                  className={inputClass('date_format')}
                >
                  {DATE_FORMAT_OPTIONS.map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {fmt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="org-language" className="block text-sm font-medium text-slate-700">
                  Default Language
                </label>
                <select
                  id="org-language"
                  value={values.default_language}
                  onChange={handleChange('default_language')}
                  className={inputClass('default_language')}
                >
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <option key={lang.value} value={lang.value}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-6 py-4">
            <button
              type="button"
              disabled={submitting}
              onClick={onCancel}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting
                ? 'Saving...'
                : mode === 'edit'
                  ? 'Save Changes'
                  : 'Create Organization'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
