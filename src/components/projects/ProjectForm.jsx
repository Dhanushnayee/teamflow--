import { useEffect, useState } from 'react';
import {
  PROJECT_PRIORITY_OPTIONS,
  PROJECT_STATUS_OPTIONS,
  validateProjectForm,
} from '../../utils/projectHelpers.js';

export default function ProjectForm({
  mode = 'create',
  initialValues = null,
  teams = [],
  employees = [],
  submitting = false,
  serverError = '',
  serverFieldErrors = {},
  onSubmit,
  onCancel,
}) {
  const [values, setValues] = useState({
    name: '',
    project_key: '',
    description: '',
    logo: '',
    team: '',
    manager: '',
    start_date: new Date().toISOString().slice(0, 10),
    end_date: '',
    priority: 'medium',
    status: 'planning',
    budget: '',
    member_ids: [],
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!initialValues) return;
    setValues({
      name: initialValues.name || '',
      project_key: initialValues.project_key || '',
      description: initialValues.description || '',
      logo: initialValues.logo || '',
      team: initialValues.team ? String(initialValues.team) : '',
      manager: initialValues.manager ? String(initialValues.manager) : '',
      start_date: initialValues.start_date || new Date().toISOString().slice(0, 10),
      end_date: initialValues.end_date || '',
      priority: initialValues.priority || 'medium',
      status: initialValues.status || 'planning',
      budget:
        initialValues.budget !== null && initialValues.budget !== undefined
          ? String(initialValues.budget)
          : '',
      member_ids: [],
    });
  }, [initialValues]);

  const combinedErrors = { ...errors, ...(serverFieldErrors || {}) };

  const handleChange = (field, nextValue) => {
    setValues((prev) => ({ ...prev, [field]: nextValue }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const toggleMember = (empId) => {
    setValues((prev) => {
      const exists = prev.member_ids.includes(empId);
      return {
        ...prev,
        member_ids: exists
          ? prev.member_ids.filter((id) => id !== empId)
          : [...prev.member_ids, empId],
      };
    });
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const validation = validateProjectForm(values);
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      return;
    }

    const payload = {
      name: values.name.trim(),
      project_key: values.project_key.trim().toUpperCase(),
      description: values.description.trim(),
      logo: values.logo.trim(),
      team: values.team ? Number(values.team) : null,
      manager: values.manager ? Number(values.manager) : null,
      start_date: values.start_date,
      end_date: values.end_date || null,
      priority: values.priority,
      status: values.status,
      budget: values.budget === '' ? null : Number(values.budget),
    };

    if (mode === 'create') {
      payload.member_ids = values.member_ids;
    }

    onSubmit?.(payload);
  };

  const inputClass = (field) =>
    `w-full rounded-lg border px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
      combinedErrors[field]
        ? 'border-rose-400 bg-rose-50/40 focus:border-rose-500 focus:ring-rose-500/20'
        : 'border-slate-200 bg-white focus:border-blue-500 focus:ring-blue-500/20'
    }`;

  return (
    <form onSubmit={handleSubmit} className="space-y-6" noValidate>
      {serverError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {serverError}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">Core Details</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          Project key must be unique within your organization (for example, TEAM-006).
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label htmlFor="project-name" className="mb-1 block text-xs font-medium text-slate-700">
              Project Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="project-name"
              type="text"
              value={values.name}
              onChange={(e) => handleChange('name', e.target.value)}
              placeholder="e.g., Customer Portal Redesign"
              className={inputClass('name')}
            />
            {combinedErrors.name && (
              <p className="mt-1 text-xs text-rose-600">{combinedErrors.name}</p>
            )}
          </div>

          <div>
            <label htmlFor="project-key" className="mb-1 block text-xs font-medium text-slate-700">
              Project Key <span className="text-rose-500">*</span>
            </label>
            <input
              id="project-key"
              type="text"
              value={values.project_key}
              onChange={(e) => handleChange('project_key', e.target.value.toUpperCase())}
              placeholder="TEAM-006"
              className={`${inputClass('project_key')} font-mono uppercase`}
            />
            {combinedErrors.project_key && (
              <p className="mt-1 text-xs text-rose-600">{combinedErrors.project_key}</p>
            )}
          </div>
        </div>

        <div className="mt-4">
          <label
            htmlFor="project-description"
            className="mb-1 block text-xs font-medium text-slate-700"
          >
            Description
          </label>
          <textarea
            id="project-description"
            rows={3}
            value={values.description}
            onChange={(e) => handleChange('description', e.target.value)}
            placeholder="Summarize scope, deliverables, and key outcomes..."
            className={inputClass('description')}
          />
        </div>

        <div className="mt-4">
          <label htmlFor="project-logo" className="mb-1 block text-xs font-medium text-slate-700">
            Project Logo URL (optional)
          </label>
          <input
            id="project-logo"
            type="url"
            value={values.logo}
            onChange={(e) => handleChange('logo', e.target.value)}
            placeholder="https://example.com/logo.png"
            className={inputClass('logo')}
          />
          {combinedErrors.logo && (
            <p className="mt-1 text-xs text-rose-600">{combinedErrors.logo}</p>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900">Ownership & Schedule</h2>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="project-team" className="mb-1 block text-xs font-medium text-slate-700">
              Assigned Team
            </label>
            <select
              id="project-team"
              value={values.team}
              onChange={(e) => handleChange('team', e.target.value)}
              className={inputClass('team')}
            >
              <option value="">No team assigned</option>
              {teams.map((t) => (
                <option key={t.id} value={String(t.id)}>
                  {t.name} ({t.department})
                </option>
              ))}
            </select>
            {combinedErrors.team && (
              <p className="mt-1 text-xs text-rose-600">{combinedErrors.team}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="project-manager"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Project Manager
            </label>
            <select
              id="project-manager"
              value={values.manager}
              onChange={(e) => handleChange('manager', e.target.value)}
              className={inputClass('manager')}
            >
              <option value="">Unassigned</option>
              {employees.map((emp) => (
                <option key={emp.id} value={String(emp.id)}>
                  {emp.full_name} ({emp.employee_id})
                </option>
              ))}
            </select>
            {combinedErrors.manager && (
              <p className="mt-1 text-xs text-rose-600">{combinedErrors.manager}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="project-start-date"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Start Date <span className="text-rose-500">*</span>
            </label>
            <input
              id="project-start-date"
              type="date"
              value={values.start_date}
              onChange={(e) => handleChange('start_date', e.target.value)}
              className={inputClass('start_date')}
            />
            {combinedErrors.start_date && (
              <p className="mt-1 text-xs text-rose-600">{combinedErrors.start_date}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="project-end-date"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Target End Date
            </label>
            <input
              id="project-end-date"
              type="date"
              value={values.end_date}
              onChange={(e) => handleChange('end_date', e.target.value)}
              className={inputClass('end_date')}
            />
            {combinedErrors.end_date && (
              <p className="mt-1 text-xs text-rose-600">{combinedErrors.end_date}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="project-priority"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Priority
            </label>
            <select
              id="project-priority"
              value={values.priority}
              onChange={(e) => handleChange('priority', e.target.value)}
              className={inputClass('priority')}
            >
              {PROJECT_PRIORITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="project-status"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Status
            </label>
            <select
              id="project-status"
              value={values.status}
              onChange={(e) => handleChange('status', e.target.value)}
              className={inputClass('status')}
            >
              {PROJECT_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="project-budget"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Budget (USD, optional)
            </label>
            <input
              id="project-budget"
              type="number"
              min="0"
              step="0.01"
              value={values.budget}
              onChange={(e) => handleChange('budget', e.target.value)}
              placeholder="e.g., 75000"
              className={`${inputClass('budget')} tabular-nums`}
            />
            {combinedErrors.budget && (
              <p className="mt-1 text-xs text-rose-600">{combinedErrors.budget}</p>
            )}
          </div>
        </div>
      </div>

      {mode === 'create' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Initial Project Members</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                The selected project manager is automatically added as a member.
              </p>
            </div>
            <span className="text-xs font-medium text-slate-500 tabular-nums">
              {values.member_ids.length} selected
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {employees.map((emp) => {
              const checked =
                values.member_ids.includes(emp.id) || Number(values.manager) === emp.id;
              const isManager = Number(values.manager) === emp.id;
              return (
                <label
                  key={emp.id}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs transition-colors ${
                    checked
                      ? 'border-blue-300 bg-blue-50/50 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={isManager}
                    onChange={() => toggleMember(emp.id)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{emp.full_name}</span>
                    <span className="block truncate text-[11px] text-slate-500">
                      {emp.job_title} · {emp.employee_id}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
          {combinedErrors.member_ids && (
            <p className="mt-2 text-xs text-rose-600">{combinedErrors.member_ids}</p>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2.5">
        {onCancel && (
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting
            ? mode === 'create'
              ? 'Creating Project...'
              : 'Saving Changes...'
            : mode === 'create'
              ? 'Create Project'
              : 'Save Changes'}
        </button>
      </div>
    </form>
  );
}
