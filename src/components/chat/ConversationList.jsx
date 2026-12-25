import { Plus } from 'lucide-react';
import ChatSearch from './ChatSearch.jsx';
import ChannelList from './ChannelList.jsx';
import { groupConversationsByType } from '../../utils/chatHelpers.js';

export default function ConversationList({
  conversations = [],
  currentActorId,
  organizationId,
  selectedConversationId,
  onlineMemberIds = [],
  searchQuery,
  onSearchChange,
  filterType,
  onFilterTypeChange,
  onSelectConversation,
  onOpenNewModal,
  loading = false,
}) {
  const grouped = groupConversationsByType(conversations);

  const tabs = [
    { key: 'ALL', label: 'All' },
    { key: 'DIRECT', label: 'Direct' },
    { key: 'GROUP', label: 'Groups' },
    { key: 'CHANNEL', label: 'Channels' },
  ];

  const showDirect = filterType === 'ALL' || filterType === 'DIRECT';
  const showGroups = filterType === 'ALL' || filterType === 'GROUP';
  const showChannels = filterType === 'ALL' || filterType === 'CHANNEL';

  return (
    <aside className="flex h-full w-full flex-col border-r border-slate-200 bg-white">
      <div className="shrink-0 space-y-3 border-b border-slate-200 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Messages
          </h2>
          <button
            type="button"
            onClick={onOpenNewModal}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-medium text-white transition-colors hover:bg-blue-700 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New</span>
          </button>
        </div>

        <ChatSearch
          value={searchQuery}
          onChange={onSearchChange}
          organizationId={organizationId}
          actorId={currentActorId}
          onSelectConversation={onSelectConversation}
        />

        <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => onFilterTypeChange(tab.key)}
              className={`rounded-md py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                filterType === tab.key
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="main-scroll flex-1 overflow-y-auto p-3 space-y-5">
        {loading ? (
          <div className="space-y-2.5 p-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="flex items-center gap-3 animate-pulse">
                <div className="h-9 w-9 shrink-0 rounded-full bg-slate-200" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3 w-2/3 rounded bg-slate-200" />
                  <div className="h-2.5 w-4/5 rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : conversations.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <p className="text-sm font-medium text-slate-700">No conversations yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Start a direct message, group, or channel with your team.
            </p>
            <button
              type="button"
              onClick={onOpenNewModal}
              className="mt-3 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
            >
              Start Conversation
            </button>
          </div>
        ) : (
          <>
            {showDirect ? (
              <ChannelList
                title="Direct Messages"
                conversations={grouped.direct}
                currentActorId={currentActorId}
                selectedConversationId={selectedConversationId}
                onlineMemberIds={onlineMemberIds}
                onSelect={onSelectConversation}
                emptyLabel="No direct messages"
              />
            ) : null}

            {showGroups ? (
              <ChannelList
                title="Group Conversations"
                conversations={grouped.groups}
                currentActorId={currentActorId}
                selectedConversationId={selectedConversationId}
                onlineMemberIds={onlineMemberIds}
                onSelect={onSelectConversation}
                emptyLabel="No group conversations"
              />
            ) : null}

            {showChannels ? (
              <>
                <ChannelList
                  title="Project Channels"
                  conversations={grouped.projects}
                  currentActorId={currentActorId}
                  selectedConversationId={selectedConversationId}
                  onlineMemberIds={onlineMemberIds}
                  onSelect={onSelectConversation}
                  emptyLabel="No project channels"
                />
                <ChannelList
                  title="Team Channels"
                  conversations={grouped.teams}
                  currentActorId={currentActorId}
                  selectedConversationId={selectedConversationId}
                  onlineMemberIds={onlineMemberIds}
                  onSelect={onSelectConversation}
                  emptyLabel="No team channels"
                />
              </>
            ) : null}
          </>
        )}
      </div>
    </aside>
  );
}
