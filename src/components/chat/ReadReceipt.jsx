import { Check, CheckCheck } from 'lucide-react';

export default function ReadReceipt({ receipts = [], senderId, status = 'sent' }) {
  const othersRead = (receipts || []).filter(
    (r) => Number(r.organization_membership) !== Number(senderId)
  );
  const isRead = othersRead.length > 0;

  if (status === 'sending') {
    return <span className="text-[11px] text-slate-400">Sending...</span>;
  }

  if (status === 'failed') {
    return <span className="text-[11px] font-medium text-rose-600">Failed</span>;
  }

  const label = isRead
    ? `Read by ${othersRead.map((r) => r.member_name || 'Member').join(', ')}`
    : 'Delivered';

  return (
    <span
      className={`inline-flex items-center gap-0.5 ${isRead ? 'text-blue-600' : 'text-slate-400'}`}
      title={label}
      aria-label={label}
    >
      {isRead ? (
        <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <Check className="h-3.5 w-3.5" aria-hidden="true" />
      )}
    </span>
  );
}
