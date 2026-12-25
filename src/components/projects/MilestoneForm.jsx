import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  MILESTONE_STATUS_OPTIONS,
  validateMilestoneForm,
} from '../../utils/projectHelpers.js';

export default function MilestoneForm({
  open,
  milestone = null,
  submitting = false,
  serverError = '',
  onSubmit,
  onCancel,
}) {
  const [values, setValues] = useState({
    title: '',
    description: '',
    due_date: '',
    status: 'not_started',
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!open) return;
    setValues({
      title: milestone?.title || '',
      description: milestone?.description || '',
      due_date: milestone?.due_date || new Date().toISOString().slice(0, 10),
      status: milestone?.status || 'not_started',
    });
    setErrors({});
  }, [open, milestone]);

  if (!open) return null;

  const handleSubmit = (event) => {
    event.preventDefault();
    const validation = validateMilestoneForm(values);
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      return;
    }
    onSubmit?.({
      title: values.title.trim(),
      description: values.description.trim(),
      due_date: values.due_date,
      status: values.status,
    });
  };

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
        aria-labelledby="milestone-modal-title"
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id="milestone-modal-title" className="text-base font-semibold text-slate-900">
            {milestone ? 'Edit Milestone' : 'Add Milestone'}
          </h2>
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            aria-label="Close modal"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
          {serverError && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {serverError}
            </p>
          )}

          <div>
            <label htmlFor="ms-title" className="mb-1 block text-xs font-medium text-slate-700">
              Milestone Title <span className="text-rose-500">*</span>
            </label>
            <input
              id="ms-title"
              type="text"
              value={values.title}
              onChange={(e) => {
                setValues((prev) => ({ ...prev, title: e.target.value }));
                setErrors((prev) => ({ ...prev, title: '' }));
              }}
              placeholder="e.g., Beta Release Sign-Off"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            {errors.title && <p className="mt-1 text-xs text-rose-600">{errors.title}</p>}
          </div>

          <div>
            <label
              htmlFor="ms-description"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Description
            </label>
            <textarea
              id="ms-description"
              rows={3}
              value={values.description}
              onChange={(e) => setValues((prev) => ({ ...prev, description: e.target.value }))}
              placeholder="Key deliverables or exit criteria..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="ms-due-date"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Due Date <span className="text-rose-500">*</span>
              </label>
              <input
                id="ms-due-date"
                type="date"
                value={values.due_date}
                onChange={(e) => {
                  setValues((prev) => ({ ...prev, due_date: e.target.value }));
                  setErrors((prev) => ({ ...prev, due_date: '' }));
                }}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              {errors.due_date && (
                <p className="mt-1 text-xs text-rose-600">{errors.due_date}</p>
              )}
            </div>

            <div>
              <label htmlFor="ms-status" className="mb-1 block text-xs font-medium text-slate-700">
                Status
              </label>
              <select
                id="ms-status"
                value={values.status}
                onChange={(e) => setValues((prev) => ({ ...prev, status: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                {MILESTONE_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onCancel}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {submitting ? 'Saving...' : milestone ? 'Save Milestone' : 'Add Milestone'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
