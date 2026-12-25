import { useState } from 'react';
import { Save } from 'lucide-react';

export default function IntegrationSettings({ connection, saving = false, onSave }) {
  const [enabled, setEnabled] = useState(Boolean(connection?.enabled));
  const [settings, setSettings] = useState(() => ({ ...(connection?.settings || {}) }));

  function updateField(key, value) {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }

  function handleSubmit(e) {
    e.preventDefault();
    onSave?.({ enabled, settings });
  }

  const settingEntries = Object.entries(settings);

  return (
    <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Integration Configuration</h2>
          <p className="text-xs text-slate-500">
            Update non-secret preferences for {connection?.provider_name}.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-500"
          />
          Enabled
        </label>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {settingEntries.length === 0 ? (
          <p className="text-xs text-slate-500">No configurable fields for this integration.</p>
        ) : (
          settingEntries.map(([key, value]) => {
            const label = key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
            if (typeof value === 'boolean') {
              return (
                <label
                  key={key}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-700 cursor-pointer"
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={value}
                    onChange={(e) => updateField(key, e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-slate-900"
                  />
                </label>
              );
            }
            if (key === 'sync_direction') {
              return (
                <label key={key} className="block text-xs">
                  <span className="font-medium text-slate-700">{label}</span>
                  <select
                    value={String(value)}
                    onChange={(e) => updateField(key, e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    <option value="one_way_export">One-way export (TeamFlow → Provider)</option>
                    <option value="one_way_import">One-way import (Provider → TeamFlow)</option>
                    <option value="bidirectional">Bidirectional sync</option>
                  </select>
                </label>
              );
            }
            if (key === 'conflict_strategy') {
              return (
                <label key={key} className="block text-xs">
                  <span className="font-medium text-slate-700">{label}</span>
                  <select
                    value={String(value)}
                    onChange={(e) => updateField(key, e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    <option value="teamflow_wins">TeamFlow wins</option>
                    <option value="external_wins">External calendar wins</option>
                    <option value="manual_review">Skip conflicting events</option>
                  </select>
                </label>
              );
            }
            return (
              <label key={key} className="block text-xs">
                <span className="font-medium text-slate-700">{label}</span>
                <input
                  type={typeof value === 'number' ? 'number' : 'text'}
                  value={String(value ?? '')}
                  onChange={(e) =>
                    updateField(key, typeof value === 'number' ? Number(e.target.value) : e.target.value)
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                />
              </label>
            );
          })
        )}
      </div>

      <div className="mt-5 flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
        >
          <Save className="h-3.5 w-3.5" aria-hidden="true" />
          {saving ? 'Saving…' : 'Save Configuration'}
        </button>
      </div>
    </form>
  );
}
