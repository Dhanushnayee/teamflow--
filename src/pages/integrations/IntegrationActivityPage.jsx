import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { listIntegrationActivities } from '../../services/integrationService.js';
import { extractIntegrationError } from '../../utils/integrationHelpers.js';
import IntegrationActivityTimeline from '../../components/integrations/IntegrationActivityTimeline.jsx';

export default function IntegrationActivityPage() {
  const { activeOrgId } = useOrganization();
  const [items, setItems] = useState([]);
  const [provider, setProvider] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await listIntegrationActivities(activeOrgId, {
        ...(provider ? { provider } : {}),
        ...(status ? { status } : {}),
        limit: 60,
      });
      setItems(data?.results || []);
    } catch (err) {
      setError(extractIntegrationError(err, 'Unable to load integration activity.'));
    } finally {
      setLoading(false);
    }
  }, [activeOrgId, provider, status]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Integration Activity
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Sanitized audit trail for OAuth events, sync runs, webhook deliveries, and external links.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </header>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <select
          value={provider}
          onChange={(e) => setProvider(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700"
          aria-label="Filter by provider"
        >
          <option value="">All Providers</option>
          <option value="google_calendar">Google Calendar</option>
          <option value="gmail">Gmail</option>
          <option value="slack">Slack</option>
          <option value="microsoft_teams">Microsoft Teams</option>
          <option value="github">GitHub</option>
          <option value="google_drive">Google Drive</option>
          <option value="onedrive">OneDrive</option>
          <option value="webhooks">Webhooks</option>
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700"
          aria-label="Filter by status"
        >
          <option value="">All Outcomes</option>
          <option value="success">Success</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      {error ? (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="h-44 animate-pulse rounded-xl bg-slate-200/70" />
      ) : (
        <IntegrationActivityTimeline items={items} />
      )}
    </div>
  );
}
