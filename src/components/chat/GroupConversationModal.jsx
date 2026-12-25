import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

export default function GroupConversationModal({
  isOpen,
  onClose,
  organizationMembers = [],
  projects = [],
  teams = [],
  currentActorId,
  onCreate,
}) {
  const [type, setType] = useState('DIRECT');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [relatedProject, setRelatedProject] = useState('');
  const [relatedTeam, setRelatedTeam] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setError('');
      setName('');
      setDescription('');
      setSelectedMembers([]);
      setRelatedProject(projects[0]?.id ? String(projects[0].id) : '');
      setRelatedTeam(teams[0]?.id ? String(teams[0].id) : '');
    }
  }, [isOpen, projects, teams]);

  if (!isOpen) return null;

  const selectableMembers = organizationMembers.filter(
    (m) => Number(m.id) !== Number(currentActorId)
  );

  const toggleMember = (id) => {
    const num = Number(id);
    if (type === 'DIRECT') {
      setSelectedMembers([num]);
      return;
    }
    setSelectedMembers((prev) =>
      prev.includes(num) ? prev.filter((item) => item !== num) : [...prev, num]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (type === 'DIRECT' && selectedMembers.length !== 1) {
      setError('Select one member to start a direct conversation.');
      return;
    }
    if (type !== 'DIRECT' && !name.trim()) {
      setError('Enter a name for the conversation or channel.');
      return;
    }
    if (type === 'PROJECT_CHANNEL' && !relatedProject) {
      setError('Select an existing project for this channel.');
      return;
    }
    if (type === 'TEAM_CHANNEL' && !relatedTeam) {
      setError('Select an existing team for this channel.');
      return;
    }

    setSubmitting(true);
    try {
      await onCreate?.({
        conversation_type: type,
        name: type === 'DIRECT' ? '' : name.trim(),
        description: type === 'DIRECT' ? '' : description.trim(),
        participant_ids: selectedMembers,
        related_project: type === 'PROJECT_CHANNEL' ? Number(relatedProject) : null,
        related_team: type === 'TEAM_CHANNEL' ? Number(relatedTeam) : null,
      });
      onClose();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Unable to create conversation.');
    } finally {
      setSubmitting(false);
    }
  };

  const typeTabs = [
    { key: 'DIRECT', label: 'Direct' },
    { key: 'GROUP', label: 'Group' },
    { key: 'PROJECT_CHANNEL', label: 'Project' },
    { key: 'TEAM_CHANNEL', label: 'Team' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="New conversation"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Start a Conversation
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1">
            {typeTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setType(tab.key);
                  setSelectedMembers([]);
                  setError('');
                }}
                className={`rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  type === tab.key
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {type !== 'DIRECT' ? (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="conv-name"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  {type === 'GROUP' ? 'Group Name' : 'Channel Name'}
                </label>
                <input
                  id="conv-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={type === 'GROUP' ? 'e.g. Launch Coordination' : 'e.g. design-review'}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="conv-desc"
                  className="mb-1 block text-xs font-medium text-slate-700"
                >
                  Description
                </label>
                <textarea
                  id="conv-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Optional purpose or guidelines"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
            </div>
          ) : null}

          {type === 'PROJECT_CHANNEL' ? (
            <div>
              <label
                htmlFor="conv-project"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Linked Project
              </label>
              <select
                id="conv-project"
                value={relatedProject}
                onChange={(e) => setRelatedProject(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              >
                <option value="">Select project...</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.project_key} — {p.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {type === 'TEAM_CHANNEL' ? (
            <div>
              <label
                htmlFor="conv-team"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Linked Team
              </label>
              <select
                id="conv-team"
                value={relatedTeam}
                onChange={(e) => setRelatedTeam(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
              >
                <option value="">Select team...</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div>
            <p className="mb-1.5 text-xs font-medium text-slate-700">
              {type === 'DIRECT'
                ? 'Select Recipient'
                : 'Select Participants (optional for channels)'}
            </p>
            <div className="max-h-44 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2">
              {selectableMembers.map((m) => {
                const checked = selectedMembers.includes(Number(m.id));
                return (
                  <label
                    key={m.id}
                    className={`flex cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs transition-colors ${
                      checked ? 'bg-blue-50 text-slate-900' : 'hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <input
                        type={type === 'DIRECT' ? 'radio' : 'checkbox'}
                        name="chat-member-select"
                        checked={checked}
                        onChange={() => toggleMember(m.id)}
                        className="accent-blue-600"
                      />
                      <span className="truncate font-medium">{m.full_name}</span>
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-400">
                      {m.department}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {error ? (
            <p className="text-xs text-rose-600" role="alert">
              {error}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Creating...' : 'Create'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
