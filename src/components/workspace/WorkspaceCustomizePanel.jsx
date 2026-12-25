import { SlidersHorizontal, X } from 'lucide-react';
import { FOCUS_TABS } from '../../utils/workspaceHelpers.js';

const SECTION_TOGGLES = [
  { key: 'show_pinned_projects', label: 'Pinned Projects' },
  { key: 'show_focus', label: 'My Focus tasks' },
  { key: 'show_schedule', label: 'Upcoming Schedule' },
  { key: 'show_recent_updates', label: 'Recent Updates' },
  { key: 'show_recent_items', label: 'Recently Viewed' },
];

export default function WorkspaceCustomizePanel({
  open,
  layout,
  saving,
  onClose,
  onUpdateLayout,
}) {
  if (!open) return null;

  return (
    <div
      role="region"
      aria-label="Customize My Workspace"
      className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 dark:border-blue-500/30 dark:bg-slate-900"
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Customize Workspace
          </h2>
          {saving ? (
            <span className="text-[11px] text-blue-600 dark:text-blue-400">Saving…</span>
          ) : (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Saved to your account</span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close customization panel"
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-white hover:text-slate-900 cursor-pointer dark:hover:bg-slate-800 dark:hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="space-y-1.5 md:col-span-2">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-300">Visible sections</p>
          <div className="flex flex-wrap gap-2">
            {SECTION_TOGGLES.map((item) => {
              const checked = layout[item.key] !== false;
              return (
                <label
                  key={item.key}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                    checked
                      ? 'border-blue-300 bg-white text-blue-700 dark:border-blue-500/60 dark:bg-blue-500/15 dark:text-blue-300'
                      : 'border-slate-200 bg-white/70 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => onUpdateLayout({ [item.key]: e.target.checked })}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  {item.label}
                </label>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div>
            <label
              htmlFor="ws-default-focus-tab"
              className="block text-xs font-medium text-slate-600 mb-1 dark:text-slate-300"
            >
              Default Focus tab
            </label>
            <select
              id="ws-default-focus-tab"
              value={layout.focus_default_tab || 'all'}
              onChange={(e) => onUpdateLayout({ focus_default_tab: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {FOCUS_TABS.map((tab) => (
                <option key={tab.id} value={tab.id}>
                  {tab.label}
                </option>
              ))}
            </select>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer dark:text-slate-300">
            <input
              type="checkbox"
              checked={Boolean(layout.compact_cards)}
              onChange={(e) => onUpdateLayout({ compact_cards: e.target.checked })}
              className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            Compact card density
          </label>
        </div>
      </div>
    </div>
  );
}
