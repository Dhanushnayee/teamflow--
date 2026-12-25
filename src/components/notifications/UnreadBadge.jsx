export default function UnreadBadge({ count = 0 }) {
  const num = Number(count) || 0;
  if (num <= 0) return null;
  const label = num > 99 ? '99+' : String(num);
  return (
    <span
      aria-label={`${num} unread notifications`}
      className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-semibold leading-none text-white tabular-nums"
    >
      {label}
    </span>
  );
}
