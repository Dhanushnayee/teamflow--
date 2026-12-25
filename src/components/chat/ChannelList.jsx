import ConversationItem from './ConversationItem.jsx';

export default function ChannelList({
  title,
  conversations = [],
  currentActorId,
  selectedConversationId,
  onlineMemberIds = [],
  onSelect,
  emptyLabel = 'None yet',
}) {
  return (
    <section className="space-y-1">
      <div className="flex items-center justify-between px-2.5 pb-0.5">
        <h3 className="text-xs font-semibold text-slate-500">{title}</h3>
        <span className="text-[11px] tabular-nums text-slate-400">
          {conversations.length}
        </span>
      </div>
      {conversations.length === 0 ? (
        <p className="px-2.5 py-1 text-xs text-slate-400">{emptyLabel}</p>
      ) : (
        <div className="space-y-0.5">
          {conversations.map((conv) => (
            <ConversationItem
              key={conv.id}
              conversation={conv}
              currentActorId={currentActorId}
              isSelected={Number(conv.id) === Number(selectedConversationId)}
              onlineMemberIds={onlineMemberIds}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </section>
  );
}
