import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import WebhookEventSelector from './WebhookEventSelector.jsx';
import { validateWebhookClientUrl } from '../../utils/integrationHelpers.js';

export default function WebhookForm({ submitting = false, onSubmit, onCancel }) {
  const [name, setName] = useState('');
  const [destinationUrl, setDestinationUrl] = useState('');
  const [events, setEvents] = useState(['task.completed']);
  const [enabled, setEnabled] = useState(true);
  const [error, setError] = useState('');

  function handleSubmit(e) {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Webhook name must be at least 2 characters.');
      return;
    }
    const urlError = validateWebhookClientUrl(destinationUrl);
    if (urlError) {
      setError(urlError);
      return;
    }
    if (events.length === 0) {
      setError('Select at least one event subscription.');
      return;
    }
    setError('');
    onSubmit?.({
      name: name.trim(),
      destination_url: destinationUrl.trim(),
      subscribed_events: events,
      enabled,
    });
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Create Outgoing Webhook</h2>
          <p className="text-xs text-slate-500">
            Payloads are signed with HMAC-SHA256. Destination URLs must use public HTTPS.
          </p>
        </div>
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
            aria-label="Close form"
          >
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {error ? (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-xs">
          <span className="font-medium text-slate-700">Endpoint Name</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Ops Slack Relay"
            required
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
          />
        </label>
        <label className="block text-xs">
          <span className="font-medium text-slate-700">HTTPS Destination URL</span>
          <input
            type="url"
            value={destinationUrl}
            onChange={(e) => setDestinationUrl(e.target.value)}
            placeholder="https://example.com/webhooks/teamflow"
            required
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
          />
        </label>
      </div>

      <div>
        <p className="mb-2 text-xs font-medium text-slate-700">Subscribed Events</p>
        <WebhookEventSelector selected={events} onChange={setEvents} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-slate-900"
          />
          Enable immediately
        </label>
        <div className="flex items-center gap-2">
          {onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
          ) : null}
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {submitting ? 'Creating…' : 'Create Webhook'}
          </button>
        </div>
      </div>
    </form>
  );
}
