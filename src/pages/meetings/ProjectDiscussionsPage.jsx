import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderKanban, Search } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  listConversations,
  listDiscussionThreads,
  sendMessage,
  togglePinMessage,
} from '../../services/chatService.js';
import { extractApiErrorMessage } from '../../services/organizationService.js';
import { DEMO_ACTOR_ID } from '../../utils/taskHelpers.js';
import DiscussionThread from '../../components/meetings/DiscussionThread.jsx';

export default function ProjectDiscussionsPage() {
  const { activeOrgId, showToast } = useOrganization();
  const [channels, setChannels] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [topicFilter, setTopicFilter] = useState('');
  const [search, setSearch] = useState('');
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!activeOrgId) return undefined;
    const controller = new AbortController();
    setLoading(true);
    listConversations({ organization: activeOrgId, type: 'PROJECT_CHANNEL' }, DEMO_ACTOR_ID, controller.signal)
      .then((res) => {
        const rows = Array.isArray(res?.results) ? res.results : Array.isArray(res) ? res : [];
        setChannels(rows);
        setSelectedId((prev) => (prev && rows.some((c) => c.id === prev) ? prev : rows[0]?.id ?? null));
      })
      .catch((err) => {
        if (err?.name !== 'CanceledError' && err?.name !== 'AbortError') {
          setError(extractApiErrorMessage(err, 'Unable to load project channels.'));
        }
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, [activeOrgId]);

  const loadThreads = useCallback(
    async (signal) => {
      if (!selectedId) {
        setMessages([]);
        return;
      }
      try {
        const res = await listDiscussionThreads(
          selectedId,
          {
            topic: topicFilter.trim() || undefined,
            q: search.trim() || undefined,
            pinned: pinnedOnly ? '1' : undefined,
          },
          DEMO_ACTOR_ID,
          signal
        );
        const rows = Array.isArray(res?.results) ? res.results : Array.isArray(res) ? res : [];
        setMessages(rows);
      } catch (err) {
        if (err?.name !== 'CanceledError' && err?.name !== 'AbortError') {
          setError(extractApiErrorMessage(err, 'Unable to load messages.'));
        }
      }
    },
    [selectedId, topicFilter, search, pinnedOnly]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadThreads(controller.signal);
    return () => controller.abort();
  }, [loadThreads]);

  async function handleSend(payload) {
    if (!selectedId) return;
    setSending(true);
    try {
      await sendMessage(selectedId, payload, DEMO_ACTOR_ID);
      await loadThreads();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Could not post message.'), 'error');
    } finally {
      setSending(false);
    }
  }

  async function handleTogglePin(messageId) {
    try {
      await togglePinMessage(messageId, DEMO_ACTOR_ID);
      await loadThreads();
    } catch (err) {
      showToast(extractApiErrorMessage(err, 'Could not update pin state.'), 'error');
    }
  }

  const activeChannel = channels.find((c) => c.id === selectedId) || null;

  return (
    <div className="mx-auto max-w-[1440px] space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Project Discussions
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Structured discussions tied to your existing project channels with topic tags and pins.
          </p>
        </div>
        <Link
          to="/messages"
          className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Open Full Chat
        </Link>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-64 animate-pulse rounded-xl bg-slate-200/60" />
      ) : !channels.length ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
          <FolderKanban className="mx-auto h-7 w-7 text-slate-300" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-slate-700">No project channels yet</p>
          <p className="mt-1 text-xs text-slate-500">
            Create a project channel inside{' '}
            <Link to="/messages" className="text-blue-600 hover:underline">
              Messages
            </Link>{' '}
            to collaborate around project milestones.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5 h-fit">
            <h2 className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Project Channels ({channels.length})
            </h2>
            {channels.map((ch) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => setSelectedId(ch.id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                  selectedId === ch.id
                    ? 'bg-blue-50 font-semibold text-blue-700'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="truncate"># {ch.name || `Project #${ch.id}`}</span>
                {ch.unread_count > 0 && (
                  <span className="rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-semibold text-white tabular-nums">
                    {ch.unread_count}
                  </span>
                )}
              </button>
            ))}
          </aside>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={`Search in #${activeChannel?.name || 'project'}...`}
                  className="w-full rounded-lg border border-slate-200 py-1.5 pl-8 pr-3 text-xs text-slate-900"
                />
              </div>
              <input
                type="text"
                value={topicFilter}
                onChange={(e) => setTopicFilter(e.target.value)}
                placeholder="Filter by topic..."
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900"
              />
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pinnedOnly}
                  onChange={(e) => setPinnedOnly(e.target.checked)}
                />
                Pinned only
              </label>
            </div>

            <DiscussionThread
              messages={messages}
              sending={sending}
              onSendMessage={handleSend}
              onTogglePin={handleTogglePin}
              placeholder={`Message #${activeChannel?.name || 'project'}...`}
            />
          </div>
        </div>
      )}
    </div>
  );
}
