export default function OnlineStatus({ online = false, showLabel = false, size = 'sm' }) {
  const dotClass = size === 'md' ? 'h-2.5 w-2.5' : 'h-2 w-2';
  const colorClass = online ? 'bg-emerald-500' : 'bg-slate-300';

  return (
    <span
      className="inline-flex items-center gap-1.5"
      title={online ? 'Online' : 'Offline'}
      aria-label={online ? 'Online' : 'Offline'}
    >
      <span
        className={`inline-block shrink-0 rounded-full ring-2 ring-white ${dotClass} ${colorClass}`}
      />
      {showLabel ? (
        <span className="text-xs text-slate-500">{online ? 'Online' : 'Offline'}</span>
      ) : null}
    </span>
  );
}
