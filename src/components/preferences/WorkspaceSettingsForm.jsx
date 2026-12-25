import { useEffect, useState } from 'react';
import { Lock, Save } from 'lucide-react';
import {
  DATE_FORMAT_OPTIONS,
  THEME_OPTIONS,
  WEEK_START_OPTIONS,
  WORKING_DAY_OPTIONS,
} from '../../utils/preferencesHelpers.js';
import LanguageSelector from './LanguageSelector.jsx';
import TimezoneSelector from './TimezoneSelector.jsx';

export default function WorkspaceSettingsForm({ settings, onSave, saving = false }) {
  const canEdit = Boolean(settings?.can_edit);
  const [form, setForm] = useState({
    name: '',
    description: '',
    industry: '',
    website: '',
    email: '',
    phone: '',
    location: '',
    address: '',
    timezone: 'UTC',
    default_language: 'en',
    working_days: ['mon', 'tue', 'wed', 'thu', 'fri'],
    work_start_time: '09:00',
    work_end_time: '18:00',
    week_starts_on: 'monday',
    default_date_format: 'YYYY-MM-DD',
    default_theme: 'light',
  });
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    if (!settings) return;
    setForm({
      name: settings.name || '',
      description: settings.description || '',
      industry: settings.industry || '',
      website: settings.website || '',
      email: settings.email || '',
      phone: settings.phone || '',
      location: settings.location || '',
      address: settings.address || '',
      timezone: settings.timezone || 'UTC',
      default_language: settings.default_language || 'en',
      working_days: Array.isArray(settings.working_days)
        ? settings.working_days
        : ['mon', 'tue', 'wed', 'thu', 'fri'],
      work_start_time: settings.work_start_time || '09:00',
      work_end_time: settings.work_end_time || '18:00',
      week_starts_on: settings.week_starts_on || 'monday',
      default_date_format: settings.default_date_format || settings.date_format || 'YYYY-MM-DD',
      default_theme: settings.default_theme || 'light',
    });
  }, [settings]);

  const toggleDay = (code) => {
    if (!canEdit) return;
    setForm((prev) => {
      const exists = prev.working_days.includes(code);
      if (exists && prev.working_days.length <= 1) return prev;
      return {
        ...prev,
        working_days: exists
          ? prev.working_days.filter((d) => d !== code)
          : [...prev.working_days, code],
      };
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!canEdit) return;
    setFieldErrors({});
    try {
      await onSave(form);
    } catch (err) {
      const serverErrors = err?.response?.data?.errors;
      if (serverErrors && typeof serverErrors === 'object') {
        setFieldErrors(serverErrors);
      }
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {!canEdit ? (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            You have read-only access to workspace settings. Only organization administrators can
            update company details, working schedules, or default workspace configuration.
          </p>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="ws-name" className="block text-sm font-medium text-slate-700">
            Organization Name
          </label>
          <input
            id="ws-name"
            type="text"
            disabled={!canEdit || saving}
            value={form.name}
            onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60"
          />
          {fieldErrors.name ? <p className="text-xs text-rose-600">{fieldErrors.name}</p> : null}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="ws-industry" className="block text-sm font-medium text-slate-700">
            Industry
          </label>
          <input
            id="ws-industry"
            type="text"
            disabled={!canEdit || saving}
            value={form.industry}
            onChange={(e) => setForm((prev) => ({ ...prev, industry: e.target.value }))}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="ws-email" className="block text-sm font-medium text-slate-700">
            Organization Email
          </label>
          <input
            id="ws-email"
            type="email"
            disabled={!canEdit || saving}
            value={form.email}
            onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60"
          />
          {fieldErrors.email ? <p className="text-xs text-rose-600">{fieldErrors.email}</p> : null}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="ws-website" className="block text-sm font-medium text-slate-700">
            Website
          </label>
          <input
            id="ws-website"
            type="url"
            placeholder="https://example.com"
            disabled={!canEdit || saving}
            value={form.website}
            onChange={(e) => setForm((prev) => ({ ...prev, website: e.target.value }))}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60"
          />
          {fieldErrors.website ? (
            <p className="text-xs text-rose-600">{fieldErrors.website}</p>
          ) : null}
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <label htmlFor="ws-description" className="block text-sm font-medium text-slate-700">
            Description
          </label>
          <textarea
            id="ws-description"
            rows={3}
            disabled={!canEdit || saving}
            value={form.description}
            onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60"
          />
        </div>
      </div>

      <div className="border-t border-slate-100 pt-5 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900">Working Schedule</h3>
        <div>
          <span className="block text-xs font-medium text-slate-500 mb-2">Working Days</span>
          <div className="flex flex-wrap gap-2">
            {WORKING_DAY_OPTIONS.map((day) => {
              const active = form.working_days.includes(day.code);
              return (
                <button
                  key={day.code}
                  type="button"
                  disabled={!canEdit || saving}
                  aria-pressed={active}
                  onClick={() => toggleDay(day.code)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                    active
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {day.label}
                </button>
              );
            })}
          </div>
          {fieldErrors.working_days ? (
            <p className="mt-1 text-xs text-rose-600">{fieldErrors.working_days}</p>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <label htmlFor="ws-start" className="block text-sm font-medium text-slate-700">
              Work Start
            </label>
            <input
              id="ws-start"
              type="time"
              disabled={!canEdit || saving}
              value={form.work_start_time}
              onChange={(e) => setForm((prev) => ({ ...prev, work_start_time: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ws-end" className="block text-sm font-medium text-slate-700">
              Work End
            </label>
            <input
              id="ws-end"
              type="time"
              disabled={!canEdit || saving}
              value={form.work_end_time}
              onChange={(e) => setForm((prev) => ({ ...prev, work_end_time: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ws-week-start" className="block text-sm font-medium text-slate-700">
              Week Starts On
            </label>
            <select
              id="ws-week-start"
              disabled={!canEdit || saving}
              value={form.week_starts_on}
              onChange={(e) => setForm((prev) => ({ ...prev, week_starts_on: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60"
            >
              {WEEK_START_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-100 pt-5 grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="ws-tz" className="block text-sm font-medium text-slate-700">
            Organization Timezone
          </label>
          <TimezoneSelector
            id="ws-tz"
            value={form.timezone}
            disabled={!canEdit || saving}
            onChange={(tz) => setForm((prev) => ({ ...prev, timezone: tz }))}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="ws-lang" className="block text-sm font-medium text-slate-700">
            Default Language
          </label>
          <LanguageSelector
            id="ws-lang"
            value={form.default_language}
            disabled={!canEdit || saving}
            onChange={(lang) => setForm((prev) => ({ ...prev, default_language: lang }))}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="ws-date-fmt" className="block text-sm font-medium text-slate-700">
            Default Date Format
          </label>
          <select
            id="ws-date-fmt"
            disabled={!canEdit || saving}
            value={form.default_date_format}
            onChange={(e) => setForm((prev) => ({ ...prev, default_date_format: e.target.value }))}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60"
          >
            {DATE_FORMAT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label} ({opt.example})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="ws-theme" className="block text-sm font-medium text-slate-700">
            Default Workspace Theme
          </label>
          <select
            id="ws-theme"
            disabled={!canEdit || saving}
            value={form.default_theme}
            onChange={(e) => setForm((prev) => ({ ...prev, default_theme: e.target.value }))}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60"
          >
            {THEME_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {canEdit ? (
        <div className="flex justify-end border-t border-slate-100 pt-4">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {saving ? 'Saving...' : 'Save Workspace Settings'}
          </button>
        </div>
      ) : null}
    </form>
  );
}
