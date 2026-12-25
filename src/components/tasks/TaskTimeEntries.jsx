import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { deleteTimeEntry } from '../../services/taskAutomationService.js';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import { formatRelativeTimestamp } from '../../utils/organizationHelpers.js';
import { formatDurationMinutes } from '../../utils/taskAutomationHelpers.js';

export default function TaskTimeEntries({
  entries = [],
  actorId,
  isAdmin = false,
  onChange,
  onToast,
}) {
  const [deletingId, setDeletingId] = useState(null);

  if (entries.length === 0) {
    return (
      <p className="text-xs text-slate-400">
        No time entries recorded yet.
      </p>
    );
  }

  async function handleDelete(entry) {
    setDeletingId(entry.id);
    try {
      await deleteTimeEntry(entry.id, actorId);
      onToast?.('Time entry removed.');
      await onChange?.();
    } catch (err) {
      onToast?.(extractApiErrorMessage(err, 'Failed to delete time entry.'), 'error');
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
      {entries.map((entry) => {
        const canDelete = isAdmin || Number(entry.user_id) === Number(actorId);
        return (
          <li
            key={entry.id}
            className="flex items-start justify-between gap-2 px-3 py-2 text-xs"
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-800">
                  {entry.user_name || 'Member'}
                </span>
                <span className="font-mono font-semibold text-blue-700 tabular-nums">
                  {entry.is_running
                    ? entry.is_paused
                      ? `${formatDurationMinutes(entry.duration_minutes)} (paused)`
                      : 'Running'
                    : formatDurationMinutes(entry.duration_minutes)}
                </span>
              </div>
              {entry.note && (
                <p className="mt-0.5 text-slate-600">{entry.note}</p>
              )}
              <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                {formatRelativeTimestamp(entry.created_at || entry.started_at)}
              </p>
            </div>
            {canDelete && !entry.is_running && (
              <button
                type="button"
                disabled={deletingId === entry.id}
                onClick={() => handleDelete(entry)}
                aria-label="Delete time entry"
                className="shrink-0 rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
