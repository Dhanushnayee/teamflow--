import { useEffect } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

const VARIANT_MAP = {
  success: {
    container: 'border-emerald-200 bg-white text-slate-900',
    iconWrap: 'bg-emerald-50 text-emerald-600',
    Icon: CheckCircle2,
    role: 'status',
  },
  error: {
    container: 'border-rose-200 bg-white text-slate-900',
    iconWrap: 'bg-rose-50 text-rose-600',
    Icon: AlertCircle,
    role: 'alert',
  },
  info: {
    container: 'border-blue-200 bg-white text-slate-900',
    iconWrap: 'bg-blue-50 text-blue-600',
    Icon: Info,
    role: 'status',
  },
};

export default function Toast({ toast, onDismiss }) {
  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => {
      onDismiss?.();
    }, 3600);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast?.message) return null;

  const variant = VARIANT_MAP[toast.type] || VARIANT_MAP.success;
  const { Icon } = variant;

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-50 flex max-w-sm justify-end sm:right-6 sm:bottom-6">
      <div
        role={variant.role}
        aria-live={variant.role === 'alert' ? 'assertive' : 'polite'}
        className={`pointer-events-auto flex w-full items-start gap-3 rounded-xl border px-4 py-3 shadow-lg ${variant.container}`}
      >
        <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${variant.iconWrap}`}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <p className="min-w-0 flex-1 pt-0.5 text-sm font-medium leading-snug text-slate-800">
          {toast.message}
        </p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="shrink-0 rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
