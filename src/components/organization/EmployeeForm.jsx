import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  MEMBERSHIP_STATUS_OPTIONS,
  ROLE_OPTIONS,
  validateEmployeeForm,
} from '../../utils/organizationHelpers.js';

function getTodayIso() {
  return new Date().toISOString().slice(0, 10);
}

function buildInitialEmployee(employee) {
  if (!employee) {
    return {
      employee_id: '',
      full_name: '',
      email: '',
      phone: '',
      job_title: '',
      department: '',
      role: 'employee',
      joined_at: getTodayIso(),
      status: 'active',
    };
  }
  return {
    employee_id: employee.employee_id || '',
    full_name: employee.full_name || '',
    email: employee.email || '',
    phone: employee.phone || '',
    job_title: employee.job_title || '',
    department: employee.department || '',
    role: employee.role || 'employee',
    joined_at: employee.joined_at || getTodayIso(),
    status: employee.status || 'active',
  };
}

export default function EmployeeForm({
  open,
  mode = 'create',
  initialValues = null,
  submitting = false,
  serverError = '',
  serverFieldErrors = {},
  onSubmit,
  onCancel,
}) {
  const [values, setValues] = useState(() => buildInitialEmployee(initialValues));
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (open) {
      setValues(buildInitialEmployee(initialValues));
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
    const validationErrors = validateEmployeeForm(values);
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
        aria-labelledby="employee-form-title"
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="employee-form-title" className="text-lg font-semibold text-slate-900">
              {mode === 'edit' ? 'Edit Employee' : 'Add Employee'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Admin-controlled directory entry. Authentication arrives in the final phase.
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
          <div className="main-scroll flex-1 space-y-4 overflow-y-auto px-6 py-5">
            {serverError ? (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
              >
                {serverError}
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="emp-id" className="block text-sm font-medium text-slate-700">
                  Employee ID <span className="text-rose-500">*</span>
                </label>
                <input
                  id="emp-id"
                  type="text"
                  value={values.employee_id}
                  onChange={handleChange('employee_id')}
                  placeholder="TF-1015"
                  className={`${inputClass('employee_id')} font-mono`}
                />
                {errors.employee_id ? (
                  <p className="mt-1 text-xs text-rose-600">{errors.employee_id}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="emp-full-name" className="block text-sm font-medium text-slate-700">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="emp-full-name"
                  type="text"
                  value={values.full_name}
                  onChange={handleChange('full_name')}
                  placeholder="Jordan Lee"
                  className={inputClass('full_name')}
                />
                {errors.full_name ? (
                  <p className="mt-1 text-xs text-rose-600">{errors.full_name}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="emp-email" className="block text-sm font-medium text-slate-700">
                  Email <span className="text-rose-500">*</span>
                </label>
                <input
                  id="emp-email"
                  type="email"
                  value={values.email}
                  onChange={handleChange('email')}
                  placeholder="jordan.lee@teamflow.local"
                  className={inputClass('email')}
                />
                {errors.email ? (
                  <p className="mt-1 text-xs text-rose-600">{errors.email}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="emp-phone" className="block text-sm font-medium text-slate-700">
                  Phone
                </label>
                <input
                  id="emp-phone"
                  type="text"
                  value={values.phone}
                  onChange={handleChange('phone')}
                  placeholder="+91 98480 12345"
                  className={inputClass('phone')}
                />
              </div>

              <div>
                <label htmlFor="emp-title" className="block text-sm font-medium text-slate-700">
                  Job Title <span className="text-rose-500">*</span>
                </label>
                <input
                  id="emp-title"
                  type="text"
                  value={values.job_title}
                  onChange={handleChange('job_title')}
                  placeholder="Senior Engineer"
                  className={inputClass('job_title')}
                />
                {errors.job_title ? (
                  <p className="mt-1 text-xs text-rose-600">{errors.job_title}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="emp-department" className="block text-sm font-medium text-slate-700">
                  Department <span className="text-rose-500">*</span>
                </label>
                <input
                  id="emp-department"
                  type="text"
                  value={values.department}
                  onChange={handleChange('department')}
                  placeholder="Engineering"
                  className={inputClass('department')}
                />
                {errors.department ? (
                  <p className="mt-1 text-xs text-rose-600">{errors.department}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="emp-role" className="block text-sm font-medium text-slate-700">
                  Organization Role
                </label>
                <select
                  id="emp-role"
                  value={values.role}
                  onChange={handleChange('role')}
                  className={inputClass('role')}
                >
                  {ROLE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {errors.role ? (
                  <p className="mt-1 text-xs text-rose-600">{errors.role}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="emp-joined" className="block text-sm font-medium text-slate-700">
                  Joining Date <span className="text-rose-500">*</span>
                </label>
                <input
                  id="emp-joined"
                  type="date"
                  value={values.joined_at}
                  onChange={handleChange('joined_at')}
                  className={inputClass('joined_at')}
                />
                {errors.joined_at ? (
                  <p className="mt-1 text-xs text-rose-600">{errors.joined_at}</p>
                ) : null}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="emp-status" className="block text-sm font-medium text-slate-700">
                  Status
                </label>
                <select
                  id="emp-status"
                  value={values.status}
                  onChange={handleChange('status')}
                  className={inputClass('status')}
                >
                  {MEMBERSHIP_STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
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
                  : 'Add Employee'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
