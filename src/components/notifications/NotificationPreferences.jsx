import { NOTIFICATION_CATEGORIES } from '../../utils/notificationHelpers.js';

export default function NotificationPreferences({
  preferences = [],
  savingCategory = null,
  onToggle,
}) {
  const prefMap = new Map(preferences.map((p) => [p.category, p]));

  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <div className="grid grid-cols-[minmax(0,1fr)_90px_90px] items-center gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        <span>Category</span>
        <span className="text-center">In-App</span>
        <span className="text-center">Email</span>
      </div>

      <div className="divide-y divide-slate-100">
        {NOTIFICATION_CATEGORIES.filter((c) => c.value !== 'SYSTEM').map((cat) => {
          const pref = prefMap.get(cat.value) || {
            category: cat.value,
            in_app_enabled: true,
            email_enabled: false,
          };
          const busy = savingCategory === cat.value;
          return (
            <div
              key={cat.value}
              className="grid grid-cols-[minmax(0,1fr)_90px_90px] items-center gap-3 px-5 py-4"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900">{cat.label}</p>
                <p className="mt-0.5 text-xs text-slate-500 leading-relaxed">
                  {cat.description}
                </p>
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  role="switch"
                  disabled={busy}
                  aria-checked={Boolean(pref.in_app_enabled)}
                  aria-label={`Toggle in-app notifications for ${cat.label}`}
                  onClick={() =>
                    onToggle(cat.value, { in_app_enabled: !pref.in_app_enabled })
                  }
                  className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer disabled:opacity-50 ${
                    pref.in_app_enabled ? 'bg-slate-900' : 'bg-slate-200'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                      pref.in_app_enabled ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  role="switch"
                  disabled={busy}
                  aria-checked={Boolean(pref.email_enabled)}
                  aria-label={`Toggle email notifications for ${cat.label}`}
                  onClick={() =>
                    onToggle(cat.value, { email_enabled: !pref.email_enabled })
                  }
                  className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer disabled:opacity-50 ${
                    pref.email_enabled ? 'bg-blue-600' : 'bg-slate-200'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                      pref.email_enabled ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="border-t border-slate-200 bg-slate-50/60 px-5 py-3 text-xs text-slate-500">
        Email notifications are delivered asynchronously via Celery using environment-configured SMTP settings in the Django backend. Mobile/web push toggles are intentionally omitted until push infrastructure is implemented.
      </div>
    </div>
  );
}
