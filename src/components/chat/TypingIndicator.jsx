export default function TypingIndicator({ users = [] }) {
  if (!users || users.length === 0) {
    return <div className="h-5" aria-hidden="true" />;
  }

  let text = '';
  if (users.length === 1) {
    text = `${users[0].full_name} is typing...`;
  } else if (users.length === 2) {
    text = `${users[0].full_name} and ${users[1].full_name} are typing...`;
  } else {
    text = `${users[0].full_name} and ${users.length - 1} others are typing...`;
  }

  return (
    <div
      className="flex h-5 items-center gap-2 text-xs text-slate-500"
      aria-live="polite"
    >
      <span className="inline-flex items-center gap-0.5" aria-hidden="true">
        <span className="h-1.5 w-1.5 rounded-full bg-blue-500/70 animate-bounce [animation-delay:0ms]" />
        <span className="h-1.5 w-1.5 rounded-full bg-blue-500/70 animate-bounce [animation-delay:150ms]" />
        <span className="h-1.5 w-1.5 rounded-full bg-blue-500/70 animate-bounce [animation-delay:300ms]" />
      </span>
      <span className="truncate">{text}</span>
    </div>
  );
}
