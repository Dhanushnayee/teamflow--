import { useEffect, useState } from 'react';
import { Check, Copy, Trash2, UserPlus, X } from 'lucide-react';
import {
  addCollaborator,
  listCollaborators,
  removeCollaborator,
  updateWhiteboard,
} from '../../services/whiteboardService.js';
import { apiClient, getNetworkErrorMessage } from '../../services/api.js';

export default function WhiteboardShareModal({ board, myRole, onClose, onBoardUpdated }) {
  const [visibility, setVisibility] = useState(board?.visibility || 'organization');
  const [collaborators, setCollaborators] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [selectedRole, setSelectedRole] = useState('editor');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const isOwner = myRole === 'owner';

  useEffect(() => {
    if (!board?.id) return;
    listCollaborators(board.id)
      .then(setCollaborators)
      .catch(() => setCollaborators([]));
    if (board.organization) {
      apiClient
        .get(`/organizations/${board.organization}/employees/`)
        .then((res) => setEmployees(res.data?.results || res.data || []))
        .catch(() => setEmployees([]));
    }
  }, [board?.id, board?.organization]);

  const handleVisibilityChange = async (nextVis) => {
    if (!isOwner) return;
    setVisibility(nextVis);
    setBusy(true);
    setError('');
    try {
      const updated = await updateWhiteboard(board.id, { visibility: nextVis });
      onBoardUpdated?.(updated);
    } catch (err) {
      setError(getNetworkErrorMessage(err, 'Unable to update visibility.'));
      setVisibility(board.visibility);
    } finally {
      setBusy(false);
    }
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!selectedMemberId || !isOwner) return;
    setBusy(true);
    setError('');
    try {
      const added = await addCollaborator(board.id, {
        member_id: Number(selectedMemberId),
        role: selectedRole,
      });
      setCollaborators((prev) => {
        const filtered = prev.filter((c) => c.id !== added.id);
        return [...filtered, added];
      });
      setSelectedMemberId('');
    } catch (err) {
      setError(getNetworkErrorMessage(err, 'Unable to add collaborator.'));
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (collabId) => {
    if (!isOwner) return;
    setBusy(true);
    setError('');
    try {
      await removeCollaborator(board.id, collabId);
      setCollaborators((prev) => prev.filter((c) => c.id !== collabId));
    } catch (err) {
      setError(getNetworkErrorMessage(err, 'Unable to remove collaborator.'));
    } finally {
      setBusy(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/whiteboards/${board.id}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be restricted
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Share whiteboard"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Share Whiteboard</h2>
            <p className="text-xs text-slate-500">{board?.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          ) : null}

          <div>
            <label htmlFor="wb-vis" className="mb-1.5 block text-xs font-medium text-slate-700">
              Access level
            </label>
            <select
              id="wb-vis"
              disabled={!isOwner || busy}
              value={visibility}
              onChange={(e) => handleVisibilityChange(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none disabled:bg-slate-50"
            >
              <option value="private">Private — only owner and invited collaborators</option>
              <option value="team">Team — members of the linked team</option>
              <option value="project">Project — members of the linked project</option>
              <option value="organization">Organization — all active members</option>
            </select>
          </div>

          {isOwner ? (
            <form onSubmit={handleAdd} className="flex flex-wrap gap-2">
              <select
                value={selectedMemberId}
                onChange={(e) => setSelectedMemberId(e.target.value)}
                className="min-w-[180px] flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
              >
                <option value="">Select a colleague...</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.full_name} ({emp.email})
                  </option>
                ))}
              </select>
              <select
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900"
              >
                <option value="editor">Editor</option>
                <option value="viewer">Viewer</option>
              </select>
              <button
                type="submit"
                disabled={!selectedMemberId || busy}
                className="flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5" /> Invite
              </button>
            </form>
          ) : null}

          <div>
            <p className="mb-2 text-xs font-medium text-slate-700">Invited collaborators</p>
            {collaborators.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-xs text-slate-500">
                No individual collaborators added yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {collaborators.map((c) => (
                  <li key={c.id} className="flex items-center justify-between px-3 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">{c.full_name}</p>
                      <p className="truncate text-slate-500">
                        {c.email} · {c.role === 'viewer' ? 'Viewer' : 'Editor'}
                      </p>
                    </div>
                    {isOwner ? (
                      <button
                        type="button"
                        onClick={() => handleRemove(c.id)}
                        aria-label={`Remove ${c.full_name}`}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={handleCopyLink}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Link copied' : 'Copy board link'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
