import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { TASK_PRIORITY_OPTIONS } from '../../utils/taskHelpers.js';

export default function SubtaskForm({
  employees = [],
  statuses = [],
  submitting = false,
  onSubmit,
  onCancel,
}) {
  const [title, setTitle] = useState('');
  const [assignee, setAssignee] = useState('');
  const [priority, setPriority] = useState('medium');
  const [status, setStatus] = useState('todo');
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmed = title.trim();
    if (trimmed.length < 2) {
      setError('Subtask title must be at least 2 characters.');
      return;
    }
    setError('');
    const ok = await onSubmit({
      title: trimmed,
      assignee: assignee ? Number(assignee) : null,
      priority,
      status,
      due_date: dueDate || null,
    });
    if (ok !== false) {
      setTitle('');
      setAssignee('');
      setPriority('medium');
      setStatus('todo');
      setDueDate('');
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-3"
    >
      <div>
        <label className="block text-xs font-medium text-slate-600">
          Subtask Title
        </label>
        <input
          type="text"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (error) setError('');
          }}
          placeholder="e.g., Write integration test for webhook retry"
          className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
        />
        {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
        <div>
          <label className="block text-[11px] font-medium text-slate-500">Assignee</label>
          <select
            value={assignee}
            onChange={(e) => setAssignee(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
          >
            <option value="">Unassigned</option>
            {employees.map((emp) => (
              <option key={emp.id} value={String(emp.id)}>
                {emp.full_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-500">Priority</label>
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
          >
            {TASK_PRIORITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-500">Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
          >
            {(statuses.length > 0
              ? statuses
              : [
                  { slug: 'backlog', label: 'Backlog' },
                  { slug: 'todo', label: 'Todo' },
                  { slug: 'in_progress', label: 'In Progress' },
                  { slug: 'in_review', label: 'In Review' },
                  { slug: 'done', label: 'Done' },
                ]
            ).map((st) => (
              <option key={st.slug} value={st.slug}>
                {st.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-500">Due Date</label>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-2">
        {onCancel && (
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {submitting ? 'Adding...' : 'Add Subtask'}
        </button>
      </div>
    </form>
  );
}
