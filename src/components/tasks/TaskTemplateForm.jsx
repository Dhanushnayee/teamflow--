import { useState } from 'react';
import { Save, X } from 'lucide-react';
import {
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
} from '../../utils/taskHelpers.js';

export default function TaskTemplateForm({
  initialValues = {},
  statuses = [],
  submitting = false,
  onSubmit,
  onCancel,
}) {
  const [name, setName] = useState(initialValues.name || '');
  const [description, setDescription] = useState(initialValues.description || '');
  const [priority, setPriority] = useState(initialValues.default_priority || 'medium');
  const [status, setStatus] = useState(initialValues.default_status || 'todo');
  const [estimatedHours, setEstimatedHours] = useState(
    initialValues.estimated_hours ?? ''
  );
  const [assigneeRule, setAssigneeRule] = useState(
    initialValues.default_assignee_rule || 'none'
  );
  const [labelsText, setLabelsText] = useState(
    Array.isArray(initialValues.default_labels)
      ? initialValues.default_labels.join(', ')
      : ''
  );
  const [checklistText, setChecklistText] = useState(
    Array.isArray(initialValues.checklist_items)
      ? initialValues.checklist_items.join('\n')
      : ''
  );
  const [subtasksText, setSubtasksText] = useState(
    Array.isArray(initialValues.subtasks)
      ? initialValues.subtasks.join('\n')
      : ''
  );
  const [error, setError] = useState('');

  const statusOpts =
    statuses.length > 0
      ? statuses.map((s) => ({ value: s.slug, label: s.label }))
      : TASK_STATUS_OPTIONS;

  function handleSubmit(e) {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError('Template name must be at least 2 characters.');
      return;
    }
    setError('');
    onSubmit?.({
      name: trimmed,
      description: description.trim(),
      default_priority: priority,
      default_status: status,
      estimated_hours:
        estimatedHours === '' || estimatedHours === null
          ? null
          : Number(estimatedHours),
      default_assignee_rule: assigneeRule,
      default_labels: labelsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      checklist_items: checklistText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      subtasks: subtasksText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-xs font-medium text-slate-700">
          Template Name
        </label>
        <input
          type="text"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError('');
          }}
          placeholder="e.g., Security Release Audit"
          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
        />
        {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-700">
          Default Description
        </label>
        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Reusable scope, acceptance criteria, or checklist context..."
          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div>
          <label className="block text-xs font-medium text-slate-700">
            Default Priority
          </label>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
          >
            {TASK_PRIORITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Default Status
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
          >
            {statusOpts.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Est. Hours
          </label>
          <input
            type="number"
            min="0"
            step="0.5"
            value={estimatedHours}
            onChange={(e) => setEstimatedHours(e.target.value)}
            placeholder="4"
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700">
            Assignee Rule
          </label>
          <select
            value={assigneeRule}
            onChange={(e) => setAssigneeRule(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-700 focus:border-blue-500 focus:outline-none"
          >
            <option value="none">Unassigned</option>
            <option value="creator">Task creator</option>
            <option value="project_manager">Project manager</option>
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-slate-700">
          Default Labels (comma-separated)
        </label>
        <input
          type="text"
          value={labelsText}
          onChange={(e) => setLabelsText(e.target.value)}
          placeholder="release, qa, backend"
          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-medium text-slate-700">
            Checklist Items (one per line)
          </label>
          <textarea
            rows={4}
            value={checklistText}
            onChange={(e) => setChecklistText(e.target.value)}
            placeholder={'Verify test suite passes\nUpdate changelog\nTag release'}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700">
            Default Subtasks (one per line)
          </label>
          <textarea
            rows={4}
            value={subtasksText}
            onChange={(e) => setSubtasksText(e.target.value)}
            placeholder={'Run staging smoke test\nPublish release notes'}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-2">
        {onCancel && (
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          {submitting ? 'Saving...' : 'Save Template'}
        </button>
      </div>
    </form>
  );
}
