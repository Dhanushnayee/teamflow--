import { useEffect, useState } from 'react';
import {
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
  validateTaskForm,
} from '../../utils/taskHelpers.js';

export default function TaskForm({
  initialValues = null,
  projects = [],
  teams = [],
  employees = [],
  submitLabel = 'Create Task',
  submitting = false,
  serverErrors = {},
  onSubmit,
  onCancel,
}) {
  const [values, setValues] = useState({
    title: '',
    description: '',
    project: '',
    team: '',
    assignee: '',
    priority: 'medium',
    status: 'todo',
    start_date: '',
    due_date: '',
    estimated_hours: '',
    actual_hours: '',
    tags_input: '',
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!initialValues) return;
    setValues({
      title: initialValues.title || '',
      description: initialValues.description || '',
      project: initialValues.project ? String(initialValues.project) : '',
      team: initialValues.team ? String(initialValues.team) : '',
      assignee: initialValues.assignee ? String(initialValues.assignee) : '',
      priority: initialValues.priority || 'medium',
      status: initialValues.status || 'todo',
      start_date: initialValues.start_date || '',
      due_date: initialValues.due_date || '',
      estimated_hours:
        initialValues.estimated_hours !== null &&
        initialValues.estimated_hours !== undefined
          ? String(initialValues.estimated_hours)
          : '',
      actual_hours:
        initialValues.actual_hours !== null &&
        initialValues.actual_hours !== undefined
          ? String(initialValues.actual_hours)
          : '',
      tags_input: Array.isArray(initialValues.tags)
        ? initialValues.tags.map((t) => t.name || t).join(', ')
        : initialValues.tags_input || '',
    });
  }, [initialValues]);

  const mergedErrors = { ...errors, ...serverErrors };

  function handleField(name, value) {
    setValues((prev) => {
      const next = { ...prev, [name]: value };
      if (name === 'project' && value && !prev.team) {
        const proj = projects.find((p) => String(p.id) === String(value));
        if (proj?.team) {
          next.team = String(proj.team);
        }
      }
      return next;
    });
    if (errors[name]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    const validationErrors = validateTaskForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    const tagNames = values.tags_input
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    onSubmit?.({
      title: values.title.trim(),
      description: values.description.trim(),
      project: Number(values.project),
      team: values.team ? Number(values.team) : null,
      assignee: values.assignee ? Number(values.assignee) : null,
      priority: values.priority,
      status: values.status,
      start_date: values.start_date || null,
      due_date: values.due_date || null,
      estimated_hours:
        values.estimated_hours === '' ? null : Number(values.estimated_hours),
      actual_hours:
        values.actual_hours === '' ? null : Number(values.actual_hours),
      tag_names: tagNames,
    });
  }

  const inputCls = (hasErr) =>
    `w-full rounded-lg border px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 ${
      hasErr
        ? 'border-rose-300 bg-rose-50/30 focus:border-rose-500 focus:ring-rose-500/20'
        : 'border-slate-200 bg-white focus:border-blue-500 focus:ring-blue-500/20'
    }`;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div>
        <label htmlFor="task-title" className="block text-sm font-medium text-slate-700">
          Task Title <span className="text-rose-500">*</span>
        </label>
        <input
          id="task-title"
          type="text"
          value={values.title}
          onChange={(e) => handleField('title', e.target.value)}
          placeholder="e.g. Build notification preference settings"
          className={`mt-1.5 ${inputCls(mergedErrors.title)}`}
        />
        {mergedErrors.title && (
          <p className="mt-1 text-xs text-rose-600">{mergedErrors.title}</p>
        )}
      </div>

      <div>
        <label htmlFor="task-description" className="block text-sm font-medium text-slate-700">
          Description
        </label>
        <textarea
          id="task-description"
          rows={4}
          value={values.description}
          onChange={(e) => handleField('description', e.target.value)}
          placeholder="Add acceptance criteria, context, or technical notes..."
          className={`mt-1.5 ${inputCls(mergedErrors.description)}`}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label htmlFor="task-project" className="block text-sm font-medium text-slate-700">
            Project <span className="text-rose-500">*</span>
          </label>
          <select
            id="task-project"
            value={values.project}
            onChange={(e) => handleField('project', e.target.value)}
            className={`mt-1.5 ${inputCls(mergedErrors.project)}`}
          >
            <option value="">Select project...</option>
            {projects.map((p) => (
              <option key={p.id} value={String(p.id)}>
                {p.project_key} — {p.name}
              </option>
            ))}
          </select>
          {mergedErrors.project && (
            <p className="mt-1 text-xs text-rose-600">{mergedErrors.project}</p>
          )}
        </div>

        <div>
          <label htmlFor="task-team" className="block text-sm font-medium text-slate-700">
            Assigned Team
          </label>
          <select
            id="task-team"
            value={values.team}
            onChange={(e) => handleField('team', e.target.value)}
            className={`mt-1.5 ${inputCls(mergedErrors.team)}`}
          >
            <option value="">Unassigned</option>
            {teams.map((t) => (
              <option key={t.id} value={String(t.id)}>
                {t.name}
              </option>
            ))}
          </select>
          {mergedErrors.team && (
            <p className="mt-1 text-xs text-rose-600">{mergedErrors.team}</p>
          )}
        </div>

        <div>
          <label htmlFor="task-assignee" className="block text-sm font-medium text-slate-700">
            Assignee
          </label>
          <select
            id="task-assignee"
            value={values.assignee}
            onChange={(e) => handleField('assignee', e.target.value)}
            className={`mt-1.5 ${inputCls(mergedErrors.assignee)}`}
          >
            <option value="">Unassigned</option>
            {employees.map((emp) => (
              <option key={emp.id} value={String(emp.id)}>
                {emp.full_name} ({emp.employee_id})
              </option>
            ))}
          </select>
          {mergedErrors.assignee && (
            <p className="mt-1 text-xs text-rose-600">{mergedErrors.assignee}</p>
          )}
        </div>

        <div>
          <label htmlFor="task-status" className="block text-sm font-medium text-slate-700">
            Status
          </label>
          <select
            id="task-status"
            value={values.status}
            onChange={(e) => handleField('status', e.target.value)}
            className={`mt-1.5 ${inputCls(mergedErrors.status)}`}
          >
            {TASK_STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="task-priority" className="block text-sm font-medium text-slate-700">
            Priority
          </label>
          <select
            id="task-priority"
            value={values.priority}
            onChange={(e) => handleField('priority', e.target.value)}
            className={`mt-1.5 ${inputCls(mergedErrors.priority)}`}
          >
            {TASK_PRIORITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="task-tags" className="block text-sm font-medium text-slate-700">
            Tags
          </label>
          <input
            id="task-tags"
            type="text"
            value={values.tags_input}
            onChange={(e) => handleField('tags_input', e.target.value)}
            placeholder="Backend, Security, UI"
            className={`mt-1.5 ${inputCls(mergedErrors.tag_names)}`}
          />
          <p className="mt-1 text-[11px] text-slate-400">Separate tags with commas.</p>
        </div>

        <div>
          <label htmlFor="task-start-date" className="block text-sm font-medium text-slate-700">
            Start Date
          </label>
          <input
            id="task-start-date"
            type="date"
            value={values.start_date}
            onChange={(e) => handleField('start_date', e.target.value)}
            className={`mt-1.5 ${inputCls(mergedErrors.start_date)}`}
          />
          {mergedErrors.start_date && (
            <p className="mt-1 text-xs text-rose-600">{mergedErrors.start_date}</p>
          )}
        </div>

        <div>
          <label htmlFor="task-due-date" className="block text-sm font-medium text-slate-700">
            Due Date
          </label>
          <input
            id="task-due-date"
            type="date"
            value={values.due_date}
            onChange={(e) => handleField('due_date', e.target.value)}
            className={`mt-1.5 ${inputCls(mergedErrors.due_date)}`}
          />
          {mergedErrors.due_date && (
            <p className="mt-1 text-xs text-rose-600">{mergedErrors.due_date}</p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="task-est-hours" className="block text-sm font-medium text-slate-700">
              Est. Hours
            </label>
            <input
              id="task-est-hours"
              type="number"
              min="0"
              step="0.5"
              value={values.estimated_hours}
              onChange={(e) => handleField('estimated_hours', e.target.value)}
              placeholder="0"
              className={`mt-1.5 ${inputCls(mergedErrors.estimated_hours)}`}
            />
            {mergedErrors.estimated_hours && (
              <p className="mt-1 text-xs text-rose-600">{mergedErrors.estimated_hours}</p>
            )}
          </div>
          <div>
            <label htmlFor="task-actual-hours" className="block text-sm font-medium text-slate-700">
              Actual Hrs
            </label>
            <input
              id="task-actual-hours"
              type="number"
              min="0"
              step="0.5"
              value={values.actual_hours}
              onChange={(e) => handleField('actual_hours', e.target.value)}
              placeholder="0"
              className={`mt-1.5 ${inputCls(mergedErrors.actual_hours)}`}
            />
            {mergedErrors.actual_hours && (
              <p className="mt-1 text-xs text-rose-600">{mergedErrors.actual_hours}</p>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
        {onCancel && (
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  );
}
