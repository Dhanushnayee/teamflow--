import { useEffect, useMemo, useState } from 'react';
import {
  COMPANY_SIZE_OPTIONS,
  DATE_FORMAT_OPTIONS,
  LANGUAGE_OPTIONS,
  TIMEZONE_OPTIONS,
  validateOrganizationForm,
} from '../../utils/organizationHelpers.js';

function extractSettingsValues(org) {
  return {
    name: org?.name || '',
    description: org?.description || '',
    logo: org?.logo || '',
    email: org?.email || '',
    phone: org?.phone || '',
    website: org?.website || '',
    industry: org?.industry || '',
    company_size: org?.company_size || '11-50',
    location: org?.location || '',
    address: org?.address || '',
    timezone: org?.timezone || 'UTC',
    date_format: org?.date_format || 'YYYY-MM-DD',
    default_language: org?.default_language || 'en',
  };
}

export default function OrganizationSettingsForm({
  organization,
  saving = false,
  serverError = '',
  serverFieldErrors = {},
  onSave,
}) {
  const [values, setValues] = useState(() => extractSettingsValues(organization));
  const [errors, setErrors] = useState({});

  const baseline = useMemo(
    () => extractSettingsValues(organization),
    [organization]
  );

  useEffect(() => {
    setValues(baseline);
    setErrors({});
  }, [baseline]);

  useEffect(() => {
    if (serverFieldErrors && Object.keys(serverFieldErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...serverFieldErrors }));
    }
  }, [serverFieldErrors]);

  const isDirty = useMemo(
    () => JSON.stringify(values) !== JSON.stringify(baseline),
    [values, baseline]
  );

  const handleChange = (field) => (event) => {
    const nextValue = event.target.value;
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const handleCancel = () => {
    setValues(baseline);
    setErrors({});
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const validationErrors = validateOrganizationForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    onSave?.(values);
  };

  const inputClass = (field) =>
    `mt-1.5 w-full rounded-lg border px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 ${
      errors[field]
        ? 'border-rose-400 focus:border-rose-500'
        : 'border-slate-200 focus:border-blue-500'
    }`;

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      {serverError ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {serverError}
        </div>
      ) : null}

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-base font-semibold text-slate-900">A. General Settings</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Update organization name, description, logo URL, contact details, and website.
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="set-name" className="block text-sm font-medium text-slate-700">
              Organization Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="set-name"
              type="text"
              value={values.name}
              onChange={handleChange('name')}
              className={inputClass('name')}
            />
            {errors.name ? <p className="mt-1 text-xs text-rose-600">{errors.name}</p> : null}
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="set-description" className="block text-sm font-medium text-slate-700">
              Description
            </label>
            <textarea
              id="set-description"
              rows={3}
              value={values.description}
              onChange={handleChange('description')}
              className={inputClass('description')}
            />
          </div>

          <div>
            <label htmlFor="set-logo" className="block text-sm font-medium text-slate-700">
              Logo URL
            </label>
            <input
              id="set-logo"
              type="text"
              value={values.logo}
              onChange={handleChange('logo')}
              placeholder="https://company.com/logo.png"
              className={inputClass('logo')}
            />
            {errors.logo ? <p className="mt-1 text-xs text-rose-600">{errors.logo}</p> : null}
          </div>

          <div>
            <label htmlFor="set-website" className="block text-sm font-medium text-slate-700">
              Website
            </label>
            <input
              id="set-website"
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
            <label htmlFor="set-email" className="block text-sm font-medium text-slate-700">
              Company Email <span className="text-rose-500">*</span>
            </label>
            <input
              id="set-email"
              type="email"
              value={values.email}
              onChange={handleChange('email')}
              className={inputClass('email')}
            />
            {errors.email ? <p className="mt-1 text-xs text-rose-600">{errors.email}</p> : null}
          </div>

          <div>
            <label htmlFor="set-phone" className="block text-sm font-medium text-slate-700">
              Contact Number
            </label>
            <input
              id="set-phone"
              type="text"
              value={values.phone}
              onChange={handleChange('phone')}
              className={inputClass('phone')}
            />
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-base font-semibold text-slate-900">B. Company Information</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Keep industry classification, team scale, and office location accurate.
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="set-industry" className="block text-sm font-medium text-slate-700">
              Industry
            </label>
            <input
              id="set-industry"
              type="text"
              value={values.industry}
              onChange={handleChange('industry')}
              className={inputClass('industry')}
            />
          </div>

          <div>
            <label htmlFor="set-size" className="block text-sm font-medium text-slate-700">
              Company Size
            </label>
            <select
              id="set-size"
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

          <div className="sm:col-span-2">
            <label htmlFor="set-location" className="block text-sm font-medium text-slate-700">
              Location
            </label>
            <input
              id="set-location"
              type="text"
              value={values.location}
              onChange={handleChange('location')}
              placeholder="City, Country"
              className={inputClass('location')}
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="set-address" className="block text-sm font-medium text-slate-700">
              Address
            </label>
            <textarea
              id="set-address"
              rows={2}
              value={values.address}
              onChange={handleChange('address')}
              className={inputClass('address')}
            />
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-base font-semibold text-slate-900">
            C. Organization Preferences
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Regional defaults applied across schedules, reports, and directory timestamps.
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="set-timezone" className="block text-sm font-medium text-slate-700">
              Time Zone
            </label>
            <select
              id="set-timezone"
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
            <label htmlFor="set-date-format" className="block text-sm font-medium text-slate-700">
              Date Format
            </label>
            <select
              id="set-date-format"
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
            <label htmlFor="set-language" className="block text-sm font-medium text-slate-700">
              Default Language
            </label>
            <select
              id="set-language"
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
      </section>

      <div className="flex flex-col-reverse items-stretch justify-end gap-2.5 sm:flex-row sm:items-center">
        <button
          type="button"
          onClick={handleCancel}
          disabled={!isDirty || saving}
          className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={!isDirty || saving}
          className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? 'Saving changes...' : 'Save Settings'}
        </button>
      </div>
    </form>
  );
}
