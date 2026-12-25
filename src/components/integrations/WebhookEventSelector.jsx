import { WEBHOOK_EVENTS } from '../../utils/integrationHelpers.js';

export default function WebhookEventSelector({ selected = [], onChange }) {
  function toggle(eventId) {
    if (selected.includes(eventId)) {
      onChange?.(selected.filter((e) => e !== eventId));
    } else {
      onChange?.([...selected, eventId]);
    }
  }

  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {WEBHOOK_EVENTS.map((ev) => {
        const checked = selected.includes(ev.id);
        return (
          <label
            key={ev.id}
            className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 text-xs transition-colors cursor-pointer ${
              checked
                ? 'border-slate-900 bg-slate-900/[0.04] text-slate-900'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <input
              type="checkbox"
              checked={checked}
              onChange={() => toggle(ev.id)}
              className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-slate-900"
            />
            <span className="min-w-0">
              <span className="block font-medium text-slate-900">{ev.label}</span>
              <span className="block font-mono text-[10px] text-slate-500">{ev.id}</span>
            </span>
          </label>
        );
      })}
    </div>
  );
}
