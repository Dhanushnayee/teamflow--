import IntegrationCard from './IntegrationCard.jsx';

export default function IntegrationGrid({
  items = [],
  orgId,
  isAdmin = true,
  busyId = null,
  emptyMessage = 'No integrations match the selected filters.',
  onConnected,
  onError,
  onTest,
  onSync,
  onDisconnect,
}) {
  if (!items.length) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => (
        <IntegrationCard
          key={item.provider || item.id}
          item={item}
          orgId={orgId}
          isAdmin={isAdmin}
          busyId={busyId}
          onConnected={onConnected}
          onError={onError}
          onTest={onTest}
          onSync={onSync}
          onDisconnect={onDisconnect}
        />
      ))}
    </div>
  );
}
