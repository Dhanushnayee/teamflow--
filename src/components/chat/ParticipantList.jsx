import { UserMinus, UserPlus } from 'lucide-react';
import { useState } from 'react';
import OnlineStatus from './OnlineStatus.jsx';
import { formatAvatarTone, getInitials } from '../../utils/chatHelpers.js';

export default function ParticipantList({
  participants = [],
  organizationMembers = [],
  onlineMemberIds = [],
  canManage = false,
  onAddParticipant,
  onRemoveParticipant,
  creatorId = null,
}) {
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [busy, setBusy] = useState(false);

  const activeMemberIds = new Set(participants.map((p) => Number(p.organization_membership)));
  const availableMembers = organizationMembers.filter((m) => !activeMemberIds.has(Number(m.id)));

  const handleAdd = async () => {
    if (!selectedMemberId) return;
    setBusy(true);
    try {
      await onAddParticipant?.(Number(selectedMemberId));
      setSelectedMemberId('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-semibold text-slate-500">
          Participants ({participants.length})
        </h4>
      </div>

      {canManage && availableMembers.length > 0 ? (
        <div className="flex items-center gap-1.5">
          <select
            value={selectedMemberId}
            onChange={(e) => setSelectedMemberId(e.target.value)}
            aria-label="Select member to add"
            className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
          >
            <option value="">Add member...</option>
            {availableMembers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!selectedMemberId || busy}
            onClick={handleAdd}
            aria-label="Add participant"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <ul className="space-y-1.5">
        {participants.map((p) => {
          const member = p.member || {};
          const online = onlineMemberIds.includes(Number(p.organization_membership));
          const isCreator = creatorId && Number(creatorId) === Number(p.organization_membership);
          return (
            <li
              key={p.id}
              className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="relative shrink-0">
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-full text-[11px] font-semibold ${formatAvatarTone(
                      p.organization_membership
                    )}`}
                  >
                    {getInitials(member.full_name)}
                  </div>
                  <span className="absolute -bottom-0.5 -right-0.5">
                    <OnlineStatus online={online} size="sm" />
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-slate-900">
                    {member.full_name || 'Member'}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {isCreator
                      ? 'Creator'
                      : p.role === 'admin'
                        ? 'Admin'
                        : member.job_title || 'Member'}
                  </p>
                </div>
              </div>

              {canManage && !isCreator ? (
                <button
                  type="button"
                  onClick={() => onRemoveParticipant?.(p.id)}
                  aria-label={`Remove ${member.full_name || 'member'}`}
                  title="Remove participant"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                >
                  <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
