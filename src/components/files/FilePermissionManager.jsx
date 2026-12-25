import { useState } from 'react';
import { Trash2, UserPlus } from 'lucide-react';
import {
  FILE_PERMISSION_OPTIONS,
  FILE_PERMISSION_STYLE,
} from '../../utils/fileHelpers.js';

export default function FilePermissionManager({
  file,
  permissions = [],
  members = [],
  onShare,
  onUpdatePermission,
  onRevokePermission,
}) {
  const [selectedUserId, setSelectedUserId] = useState('');
  const [selectedRole, setSelectedRole] = useState('viewer');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const canManage = file?.my_permission === 'owner';
  const existingIds = new Set(permissions.map((p) => Number(p.user)));
  const availableMembers = members.filter((m) => !existingIds.has(Number(m.id)));

  async function handleShare(e) {
    e.preventDefault();
    if (!selectedUserId) {
      setFeedback({ type: 'error', text: 'Select a workspace member to share with.' });
      return;
    }
    setBusy(true);
    setFeedback({ type: '', text: '' });
    try {
      await onShare?.({ user: Number(selectedUserId), permission: selectedRole });
      setSelectedUserId('');
      setSelectedRole('viewer');
      setFeedback({ type: 'success', text: 'Access granted and notification sent.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.response?.data?.message || 'Could not share file.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleRoleChange(permId, nextRole) {
    setFeedback({ type: '', text: '' });
    try {
      await onUpdatePermission?.(permId, nextRole);
      setFeedback({ type: 'success', text: 'Permission updated.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.response?.data?.message || 'Could not update permission.',
      });
    }
  }

  async function handleRevoke(permId) {
    setFeedback({ type: '', text: '' });
    try {
      await onRevokePermission?.(permId);
      setFeedback({ type: 'success', text: 'Access revoked.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.response?.data?.message || 'Could not revoke access.',
      });
    }
  }

  return (
    <div className="space-y-5">
      {canManage && (
        <form onSubmit={handleShare} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Share with Organization Member</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Only members in the same organization can be granted access to this document.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_160px_auto]">
            <select
              aria-label="Select member to share with"
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              <option value="">Select member...</option>
              {availableMembers.map((m) => (
                <option key={m.id} value={String(m.id)}>
                  {m.full_name} {m.email ? `(${m.email})` : ''}
                </option>
              ))}
            </select>

            <select
              aria-label="Permission level"
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
            >
              {FILE_PERMISSION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <button
              type="submit"
              disabled={busy || !selectedUserId}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              Share
            </button>
          </div>
          {feedback.text && (
            <p className={`text-xs font-medium ${feedback.type === 'success' ? 'text-emerald-600' : 'text-rose-600'}`}>
              {feedback.text}
            </p>
          )}
        </form>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Collaborators with Access ({permissions.length})
          </h2>
        </div>

        {permissions.length === 0 ? (
          <p className="px-5 py-8 text-center text-xs text-slate-500">No explicit collaborator grants yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {permissions.map((perm) => {
              const isOriginalOwner =
                Number(perm.user) === Number(file?.uploaded_by) && perm.permission === 'owner';
              const permClass =
                FILE_PERMISSION_STYLE[perm.permission] || FILE_PERMISSION_STYLE.viewer;
              return (
                <li
                  key={perm.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">
                      {perm.user_name}
                      {isOriginalOwner && (
                        <span className="ml-2 text-[10px] font-medium text-slate-400">
                          (Original Uploader)
                        </span>
                      )}
                    </p>
                    {perm.user_email && (
                      <p className="text-[11px] text-slate-500">{perm.user_email}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {canManage && !isOriginalOwner ? (
                      <>
                        <select
                          aria-label={`Change permission for ${perm.user_name}`}
                          value={perm.permission}
                          onChange={(e) => handleRoleChange(perm.id, e.target.value)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                        >
                          {FILE_PERMISSION_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleRevoke(perm.id)}
                          aria-label={`Revoke access for ${perm.user_name}`}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </>
                    ) : (
                      <span className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase ${permClass}`}>
                        {perm.permission}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
