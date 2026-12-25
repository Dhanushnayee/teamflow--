import { useEffect, useState } from 'react';
import { TEAM_STATUS_OPTIONS, validateTeamForm } from '../../utils/teamHelpers.js';

function mapInitialValues(initialValues) {
  return {
    name: initialValues?.name || '',
    description: initialValues?.description || '',
    department: initialValues?.department || '',
    avatar: initialValues?.avatar || '',
    leader: initialValues?.leader ? String(initialValues.leader) : '',
    status: initialValues?.status || 'active',
    member_ids: Array.isArray(initialValues?.member_ids)
      ? initialValues.member_ids.map(Number)
      : [],
  };
}

export default function TeamForm({
  mode = 'create',
  initialValues = null,
  employees = [],
  submitting = false,
  serverError = '',
  serverFieldErrors = {},
  onSubmit,
  onCancel,
}) {
  const [values, setValues] = useState(() => mapInitialValues(initialValues));
  const [errors, setErrors] = useState({});

  useEffect(() => {
    setValues(mapInitialValues(initialValues));
    setErrors({});
  }, [initialValues]);

  useEffect(() => {
    if (serverFieldErrors && Object.keys(serverFieldErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...serverFieldErrors }));
    }
  }, [serverFieldErrors]);

  const handleChange = (field) => (event) => {
    const nextValue = event.target.value;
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
    const validationErrors = validateTeamForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    onSubmit?.({
      name: values.name.trim(),
      description: values.description.trim(),
      department: values.department.trim(),
      avatar: values.avatar.trim(),
      leader: values.leader ? Number(values.leader) : null,
      status: values.status,
      ...(mode === 'create' ? { member_ids: values.member_ids } : {}),
    });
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

      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-base font-semibold text-slate-900">Team Information</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Team names must be unique within the organization. Only organization employees can be assigned.
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="team-name" className="block text-sm font-medium text-slate-700">
              Team Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="team-name"
              type="text"
              value={values.name}
              onChange={handleChange('name')}
              placeholder="e.g. Cloud Infrastructure"
              className={inputClass('name')}
            />
            {errors.name ? <p className="mt-1 text-xs text-rose-600">{errors.name}</p> : null}
          </div>

          <div>
            <label htmlFor="team-department" className="block text-sm font-medium text-slate-700">
              Department <span className="text-rose-500">*</span>
            </label>
            <input
              id="team-department"
              type="text"
              value={values.department}
              onChange={handleChange('department')}
              placeholder="e.g. Engineering"
              className={inputClass('department')}
            />
            {errors.department ? (
              <p className="mt-1 text-xs text-rose-600">{errors.department}</p>
            ) : null}
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="team-description" className="block text-sm font-medium text-slate-700">
              Description
            </label>
            <textarea
              id="team-description"
              rows={3}
              value={values.description}
              onChange={handleChange('description')}
              placeholder="Outline the team's mission, scope, and responsibilities."
              className={inputClass('description')}
            />
          </div>

          <div>
            <label htmlFor="team-leader" className="block text-sm font-medium text-slate-700">
              Team Leader
            </label>
            <select
              id="team-leader"
              value={values.leader}
              onChange={handleChange('leader')}
              className={inputClass('leader')}
            >
              <option value="">Unassigned</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name} ({emp.employee_id}) — {emp.department}
                </option>
              ))}
            </select>
            {errors.leader ? (
              <p className="mt-1 text-xs text-rose-600">{errors.leader}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="team-status" className="block text-sm font-medium text-slate-700">
              Status
            </label>
            <select
              id="team-status"
              value={values.status}
              onChange={handleChange('status')}
              className={inputClass('status')}
            >
              {TEAM_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {errors.status ? (
              <p className="mt-1 text-xs text-rose-600">{errors.status}</p>
            ) : null}
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="team-avatar" className="block text-sm font-medium text-slate-700">
              Team Avatar / Logo URL
            </label>
            <input
              id="team-avatar"
              type="text"
              value={values.avatar}
              onChange={handleChange('avatar')}
              placeholder="https://company.com/team-logo.png"
              className={inputClass('avatar')}
            />
            {errors.avatar ? (
              <p className="mt-1 text-xs text-rose-600">{errors.avatar}</p>
            ) : null}
          </div>
        </div>
      </div>

      {mode === 'create' ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-col gap-1 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Assign Initial Members</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Select employees from this organization. The chosen Team Leader is automatically included.
              </p>
            </div>
            <span className="text-xs font-medium text-slate-600 tabular-nums">
              {values.member_ids.length} selected
            </span>
          </div>

          {errors.member_ids ? (
            <p className="mt-3 text-xs text-rose-600">{errors.member_ids}</p>
          ) : null}

          {employees.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No organization employees available yet. Add employees in Organization Management first.
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {employees.map((emp) => {
                const isLeader = values.leader && Number(values.leader) === emp.id;
                const checked = isLeader || values.member_ids.includes(emp.id);
                return (
                  <label
                    key={emp.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors ${
                      checked
                        ? 'border-blue-300 bg-blue-50/40'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={Boolean(isLeader)}
                      onChange={() => toggleMember(emp.id)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {emp.full_name}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {emp.job_title} · {emp.employee_id}
                      </p>
                      {isLeader ? (
                        <p className="mt-0.5 text-[11px] font-medium text-blue-600">
                          Assigned as leader
                        </p>
                      ) : null}
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      <div className="flex flex-col-reverse items-stretch justify-end gap-2.5 sm:flex-row sm:items-center">
        {onCancel ? (
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            Cancel
          </button>
        ) : null}
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting
            ? 'Saving...'
            : mode === 'edit'
              ? 'Save Team Changes'
              : 'Create Team'}
        </button>
      </div>
    </form>
  );
}
