import { BellOff } from 'lucide-react';

export default function NotificationEmptyState({
  title = 'No notifications',
  description = 'You are all caught up. Alerts for tasks, meetings, and updates will appear here.',
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-400">
        <BellOff className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-slate-800">{title}</h3>
      <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">{description}</p>
    </div>
  );
}
