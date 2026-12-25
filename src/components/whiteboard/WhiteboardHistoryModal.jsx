import { useEffect, useState } from 'react';
import { History, Plus, RotateCcw, X } from 'lucide-react';
import {
  createBoardVersion,
  listBoardVersions,
  restoreBoardVersion,
} from '../../services/whiteboardService.js';
import { getNetworkErrorMessage } from '../../services/api.js';

export default function WhiteboardHistoryModal({ boardId, readOnly, onClose, onRestored }) {
  const [versions, setVersions] = useState([]);
  const [label, setLabel] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    listBoardVersions(boardId)
      .then(setVersions)
      .catch((err) => setError(getNetworkErrorMessage(err, 'Unable to load version history.')))
      .finally(() => setLoading(false));
  }, [boardId]);

  const handleSaveSnapshot = async (e) => {
    e.preventDefault();
    if (readOnly) return;
    setBusy(true);
    setError('');
    try {
      const created = await createBoardVersion(boardId, label.trim() || undefined);
      setVersions((prev) => [created, ...prev]);
      setLabel('');
    } catch (err) {
      setError(getNetworkErrorMessage(err, 'Unable to save snapshot.'));
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (versionId) => {
    if (readOnly) return;
    setBusy(true);
    setError('');
    try {
      const restored = await restoreBoardVersion(boardId, versionId);
      onRestored?.(restored);
      onClose();
    } catch (err) {
      setError(getNetworkErrorMessage(err, 'Unable to restore snapshot.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Version history"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">Version History</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close version history"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          ) : null}

          {!readOnly ? (
            <form onSubmit={handleSaveSnapshot} className="flex gap-2">
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Snapshot label (optional)"
                className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy}
                className="flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" /> Save
              </button>
            </form>
          ) : null}

          {loading ? (
            <p className="py-6 text-center text-xs text-slate-500">Loading snapshots...</p>
          ) : versions.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
              No saved snapshots yet. Save one to create a restore point.
            </p>
          ) : (
            <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
              {versions.map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">
                      v{v.version_number} · {v.label}
                    </p>
                    <p className="truncate text-slate-500">
                      {v.created_by_name} · {v.object_count ?? 0} objects ·{' '}
                      {new Date(v.created_at).toLocaleString()}
                    </p>
                  </div>
                  {!readOnly ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRestore(v.id)}
                      className="flex shrink-0 items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" /> Restore
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
