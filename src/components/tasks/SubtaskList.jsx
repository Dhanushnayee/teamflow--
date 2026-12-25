import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  CornerLeftUp,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  createSubtask,
  deleteSubtask,
  updateSubtask,
} from '../../services/taskAutomationService.js';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import { formatShortDate } from '../../utils/projectHelpers.js';
import {
  TASK_PRIORITY_DOT,
  TASK_STATUS_OPTIONS,
} from '../../utils/taskHelpers.js';
import SubtaskForm from './SubtaskForm.jsx';

export default function SubtaskList({
  taskId,
  subtasks = [],
  parentTask = null,
  completedCount = 0,
  totalCount = 0,
  employees = [],
  statuses = [],
  actorId,
  onChange,
  onToast,
}) {
  const [expanded, setExpanded] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [creating, setCreating] = useState(false);

  const effectiveTotal = totalCount || subtasks.length;
  const effectiveDone =
    completedCount || subtasks.filter((s) => s.status === 'done').length;
  const progressPct =
    effectiveTotal > 0 ? Math.round((effectiveDone / effectiveTotal) * 100) : 0;

  const statusOptions =
    statuses.length > 0
      ? statuses.map((s) => ({ value: s.slug, label: s.label }))
      : TASK_STATUS_OPTIONS;

  async function handleCreate(payload) {
    setCreating(true);
    try {
      await createSubtask(taskId, payload, actorId);
      onToast?.('Subtask created.');
      setShowForm(false);
      await onChange?.();
      return true;
    } catch (err) {
      onToast?.(extractApiErrorMessage(err, 'Failed to create subtask.'), 'error');
      return false;
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleDone(sub) {
    const nextStatus = sub.status === 'done' ? 'todo' : 'done';
    setBusyId(sub.id);
    try {
      await updateSubtask(sub.id, { status: nextStatus }, actorId);
      await onChange?.();
    } catch (err) {
      onToast?.(extractApiErrorMessage(err, 'Could not update subtask status.'), 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleFieldChange(subId, patch) {
    setBusyId(subId);
    try {
      await updateSubtask(subId, patch, actorId);
      await onChange?.();
    } catch (err) {
      onToast?.(extractApiErrorMessage(err, 'Failed to update subtask.'), 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(sub) {
    setBusyId(sub.id);
    try {
      await deleteSubtask(sub.id, actorId);
      onToast?.(`Removed subtask ${sub.task_key}.`);
      await onChange?.();
    } catch (err) {
      onToast?.(extractApiErrorMessage(err, 'Failed to delete subtask.'), 'error');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-3">
      {parentTask && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-100 bg-blue-50/60 px-3 py-2 text-xs text-blue-800">
          <CornerLeftUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Subtask of</span>
          <Link
            to={`/tasks/${parentTask.id}`}
            className="font-semibold underline decoration-blue-300 underline-offset-2 hover:text-blue-900"
          >
            {parentTask.task_key}: {parentTask.title}
          </Link>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 hover:text-slate-700 cursor-pointer"
        >
          {expanded ? (
            <ChevronDown className="h-4 w-4 text-slate-400" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
          )}
          <span>Subtasks</span>
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            ({effectiveDone}/{effectiveTotal})
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setExpanded(true);
            setShowForm((prev) => !prev);
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add Subtask
        </button>
      </div>

      {effectiveTotal > 0 && (
        <div className="flex items-center gap-2.5">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <span className="text-[11px] font-medium text-slate-500 tabular-nums">
            {progressPct}%
          </span>
        </div>
      )}

      {showForm && (
        <SubtaskForm
          employees={employees}
          statuses={statuses}
          submitting={creating}
          onSubmit={handleCreate}
          onCancel={() => setShowForm(false)}
        />
      )}

      {expanded && (
        subtasks.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 px-3 py-5 text-center text-xs text-slate-400">
            No subtasks yet. Break larger work into smaller deliverable tasks.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
            {subtasks.map((sub) => {
              const isDone = sub.status === 'done';
              const isBusy = busyId === sub.id;
              return (
                <li
                  key={sub.id}
                  className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleDone(sub)}
                      aria-label={isDone ? `Mark ${sub.task_key} incomplete` : `Mark ${sub.task_key} done`}
                      className="mt-0.5 shrink-0 text-slate-400 hover:text-emerald-600 cursor-pointer disabled:opacity-50"
                    >
                      {isDone ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                      ) : (
                        <Circle className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/tasks/${sub.id}`}
                          className="font-mono text-[11px] font-semibold text-slate-500 hover:text-blue-600"
                        >
                          {sub.task_key}
                        </Link>
                        <Link
                          to={`/tasks/${sub.id}`}
                          className={`truncate text-sm font-medium hover:text-blue-700 ${
                            isDone ? 'line-through text-slate-400' : 'text-slate-800'
                          }`}
                        >
                          {sub.title}
                        </Link>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1 capitalize">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              TASK_PRIORITY_DOT[sub.priority] || 'bg-slate-400'
                            }`}
                            aria-hidden="true"
                          />
                          {sub.priority}
                        </span>
                        {sub.due_date && (
                          <span className="tabular-nums">Due {formatShortDate(sub.due_date)}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2 pl-6 sm:pl-0">
                    <select
                      aria-label={`Assignee for ${sub.task_key}`}
                      disabled={isBusy}
                      value={sub.assignee ? String(sub.assignee) : ''}
                      onChange={(e) =>
                        handleFieldChange(sub.id, {
                          assignee: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 focus:border-blue-500 focus:outline-none"
                    >
                      <option value="">Unassigned</option>
                      {employees.map((emp) => (
                        <option key={emp.id} value={String(emp.id)}>
                          {emp.full_name}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label={`Status for ${sub.task_key}`}
                      disabled={isBusy}
                      value={sub.status}
                      onChange={(e) => handleFieldChange(sub.id, { status: e.target.value })}
                      className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 focus:border-blue-500 focus:outline-none"
                    >
                      {statusOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDelete(sub)}
                      aria-label={`Delete subtask ${sub.task_key}`}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )
      )}
    </div>
  );
}
