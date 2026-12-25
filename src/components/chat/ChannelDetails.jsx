import { useEffect, useState } from 'react';
import { FolderKanban, Hash, Users, X } from 'lucide-react';
import AttachmentPreview from './AttachmentPreview.jsx';
import ParticipantList from './ParticipantList.jsx';
import { getConversationDisplayMeta } from '../../utils/chatHelpers.js';

export default function ChannelDetails({
  conversation,
  messages = [],
  organizationMembers = [],
  onlineMemberIds = [],
  currentActorId,
  canManage = false,
  onClose,
  onUpdateConversation,
  onAddParticipant,
  onRemoveParticipant,
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setName(conversation?.name || '');
    setDescription(conversation?.description || '');
    setEditing(false);
  }, [conversation?.id, conversation?.name, conversation?.description]);

  if (!conversation) return null;

  const meta = getConversationDisplayMeta(conversation, currentActorId);
  const sharedAttachments = messages.flatMap((m) =>
    m.is_deleted ? [] : m.attachments || []
  );

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await onUpdateConversation?.({
        name: name.trim(),
        description: description.trim(),
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <aside className="flex h-full w-full flex-col border-l border-slate-200 bg-white">
      <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3.5">
        <h3 className="font-display text-sm font-semibold text-slate-900">
          Details
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details panel"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="main-scroll flex-1 overflow-y-auto p-4 space-y-6">
        <div className="space-y-2 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              {conversation.conversation_type === 'PROJECT_CHANNEL' ? (
                <FolderKanban className="h-5 w-5 text-indigo-600" aria-hidden="true" />
              ) : conversation.conversation_type === 'GROUP' ? (
                <Users className="h-5 w-5 text-blue-600" aria-hidden="true" />
              ) : (
                <Hash className="h-5 w-5 text-slate-600" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-semibold text-slate-900">
                {meta.isDirect ? meta.title : `# ${meta.title}`}
              </p>
              <p className="truncate text-xs text-slate-500">
                {conversation.conversation_type.replace('_', ' ')}
              </p>
            </div>
          </div>

          {!meta.isDirect && editing ? (
            <form onSubmit={handleSave} className="mt-3 space-y-2.5">
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Conversation name"
                className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Description"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-md px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || !name.trim()}
                  className="rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                >
                  Save
                </button>
              </div>
            </form>
          ) : (
            <>
              <p className="text-xs leading-relaxed text-slate-600">
                {conversation.description || meta.subtitle}
              </p>
              {conversation.related_project_detail ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                  <p className="font-semibold text-slate-800">
                    {conversation.related_project_detail.name}
                  </p>
                  <p className="text-slate-500">
                    {conversation.related_project_detail.project_key} ·{' '}
                    {conversation.related_project_detail.status}
                  </p>
                </div>
              ) : null}
              {conversation.related_team_detail ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                  <p className="font-semibold text-slate-800">
                    {conversation.related_team_detail.name}
                  </p>
                  <p className="text-slate-500">
                    {conversation.related_team_detail.department} ·{' '}
                    {conversation.related_team_detail.status}
                  </p>
                </div>
              ) : null}
              {canManage && !meta.isDirect ? (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  Edit details
                </button>
              ) : null}
            </>
          )}
        </div>

        <ParticipantList
          participants={conversation.participants || []}
          organizationMembers={organizationMembers}
          onlineMemberIds={onlineMemberIds}
          canManage={canManage && !meta.isDirect}
          creatorId={conversation.created_by}
          onAddParticipant={onAddParticipant}
          onRemoveParticipant={onRemoveParticipant}
        />

        <div className="space-y-2 border-t border-slate-100 pt-4">
          <h4 className="text-xs font-semibold text-slate-500">
            Shared Attachments ({sharedAttachments.length})
          </h4>
          {sharedAttachments.length === 0 ? (
            <p className="text-xs text-slate-400">No files shared yet.</p>
          ) : (
            <div className="space-y-1.5">
              {sharedAttachments.map((att) => (
                <AttachmentPreview key={att.id} attachment={att} compact />
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
