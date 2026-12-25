import { useState } from 'react';
import { CheckSquare, Plus, Square, Trash2 } from 'lucide-react';
import {
  addChecklistItem,
  deleteChecklistItem,
  updateChecklistItem,
} from '../../services/taskAutomationService.js';
import { extractApiErrorMessage } from '../../services/organizationService.js';

export default function TaskChecklist({
  taskId,
  items = [],
  completedCount = 0,
  totalCount = 0,
  actorId,
  onChange,
  onToast,
}) {
  const [newTitle, setNewTitle] = useState('');
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const total = totalCount || items.length;
  const done = completedCount || items.filter((i) => i.is_completed).length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  async function handleAdd(e) {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    setAdding(true);
    try {
      await addChecklistItem(taskId, { title }, actorId);
      setNewTitle('');
      await onChange?.();
    } catch (err) {
      onToast?.(extractApiErrorMessage(err, 'Failed to add checklist item.'), 'error');
    } finally {
      setAdding(false);
    }
  }

  async function handleToggle(item) {
    setBusyId(item.id);
    try {
      await updateChecklistItem(
        item.id,
        { is_completed: !item.is_completed },
        actorId
      );
      await onChange?.();
    } catch (err) {
      onToast?.(extractApiErrorMessage(err, 'Failed to update checklist item.'), 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(itemId) {
    setBusyId(itemId);
    try {
      await deleteChecklistItem(itemId, actorId);
      await onChange?.();
    } catch (err) {
      onToast?.(extractApiErrorMessage(err, 'Failed to remove checklist item.'), 'error');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900">
          Checklist{' '}
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            ({done}/{total})
          </span>
        </h2>
        {total > 0 && (
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            {pct}% complete
          </span>
        )}
      </div>

      {total > 0 && (
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-blue-600 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      )}

      {items.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
          {items.map((item) => {
            const busy = busyId === item.id;
            return (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 px-3 py-2"
              >
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleToggle(item)}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer disabled:opacity-50"
                >
                  {item.is_completed ? (
                    <CheckSquare className="h-4 w-4 shrink-0 text-blue-600" aria-hidden="true" />
                  ) : (
                    <Square className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                  )}
                  <span
                    className={`truncate text-sm ${
                      item.is_completed ? 'line-through text-slate-400' : 'text-slate-700'
                    }`}
                  >
                    {item.title}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDelete(item.id)}
                  aria-label={`Delete checklist item ${item.title}`}
                  className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <form onSubmit={handleAdd} className="flex gap-2">
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Add checklist item..."
          className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-800 focus:border-blue-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={adding || !newTitle.trim()}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add
        </button>
      </form>
    </div>
  );
}
