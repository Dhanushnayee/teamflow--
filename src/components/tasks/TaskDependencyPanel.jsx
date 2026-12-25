import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Link2, Plus, Trash2 } from 'lucide-react';
import {
  addDependency,
  deleteDependency,
} from '../../services/taskAutomationService.js';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import {
  DEPENDENCY_TYPE_LABEL,
  DEPENDENCY_TYPE_OPTIONS,
} from '../../utils/taskAutomationHelpers.js';
import DependencyGraph from './DependencyGraph.jsx';

export default function TaskDependencyPanel({
  task,
  blockedBy = [],
  blocking = [],
  hasUnfinishedBlocker = false,
  candidateTasks = [],
  actorId,
  onChange,
  onToast,
}) {
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [depType, setDepType] = useState('finish_to_start');
  const [submitting, setSubmitting] = useState(false);
  const [removingId, setRemovingId] = useState(null);

  const availableCandidates = candidateTasks.filter((t) => t.id !== task?.id);

  async function handleAdd(e) {
    e.preventDefault();
    if (!selectedTaskId) return;
    setSubmitting(true);
    try {
      await addDependency(
        task.id,
        {
          depends_on: Number(selectedTaskId),
          dependency_type: depType,
        },
        actorId
      );
      setSelectedTaskId('');
      onToast?.('Dependency added.');
      await onChange?.();
    } catch (err) {
      onToast?.(extractApiErrorMessage(err, 'Failed to add dependency.'), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRemove(depId) {
    setRemovingId(depId);
    try {
      await deleteDependency(depId, actorId);
      onToast?.('Dependency removed.');
      await onChange?.();
    } catch (err) {
      onToast?.(extractApiErrorMessage(err, 'Failed to remove dependency.'), 'error');
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <Link2 className="h-4 w-4 text-slate-400" aria-hidden="true" />
          Dependencies ({blockedBy.length + blocking.length})
        </h2>
        {hasUnfinishedBlocker && (
          <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            Blocked by unfinished work
          </span>
        )}
      </div>

      <DependencyGraph task={task} blockedBy={blockedBy} blocking={blocking} />

      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_200px_auto]"
      >
        <select
          value={selectedTaskId}
          onChange={(e) => setSelectedTaskId(e.target.value)}
          className="min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
        >
          <option value="">Select a task in this project...</option>
          {availableCandidates.map((cand) => (
            <option key={cand.id} value={String(cand.id)}>
              {cand.task_key} — {cand.title}
            </option>
          ))}
        </select>

        <select
          value={depType}
          onChange={(e) => setDepType(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
        >
          {DEPENDENCY_TYPE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <button
          type="submit"
          disabled={submitting || !selectedTaskId}
          className="inline-flex items-center justify-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add
        </button>
      </form>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Blocked By ({blockedBy.length})
          </h3>
          {blockedBy.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 px-3 py-3 text-xs text-slate-400">
              No blocking dependencies.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {blockedBy.map((dep) => {
                const finished =
                  dep.depends_on_status === 'done' ||
                  dep.depends_on_status === 'cancelled';
                return (
                  <li
                    key={dep.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <Link
                        to={`/tasks/${dep.depends_on}`}
                        className="font-medium text-slate-800 hover:text-blue-700"
                      >
                        <span className="font-mono font-semibold text-slate-500">
                          {dep.depends_on_key}
                        </span>{' '}
                        {dep.depends_on_title}
                      </Link>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {DEPENDENCY_TYPE_LABEL[dep.dependency_type] || dep.dependency_type}
                        {' · '}
                        <span className={finished ? 'text-emerald-600 font-medium' : 'text-amber-600 font-medium'}>
                          {dep.depends_on_status}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={removingId === dep.id}
                      onClick={() => handleRemove(dep.id)}
                      aria-label={`Remove dependency on ${dep.depends_on_key}`}
                      className="shrink-0 rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Blocking ({blocking.length})
          </h3>
          {blocking.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 px-3 py-3 text-xs text-slate-400">
              Not blocking any other tasks.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {blocking.map((dep) => (
                <li
                  key={dep.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/tasks/${dep.task}`}
                      className="font-medium text-slate-800 hover:text-blue-700"
                    >
                      <span className="font-mono font-semibold text-slate-500">
                        {dep.task_key}
                      </span>{' '}
                      {dep.task_title}
                    </Link>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {DEPENDENCY_TYPE_LABEL[dep.dependency_type] || dep.dependency_type}
                      {' · '}
                      {dep.task_status}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={removingId === dep.id}
                    onClick={() => handleRemove(dep.id)}
                    aria-label={`Remove blocking link to ${dep.task_key}`}
                    className="shrink-0 rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
