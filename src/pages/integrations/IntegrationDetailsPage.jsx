import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, RefreshCw, ShieldCheck, Unplug } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import {
  disconnectIntegration,
  getIntegrationDetails,
  syncIntegrationNow,
  testIntegrationConnection,
  updateIntegrationSettings,
} from '../../services/integrationService.js';
import { extractIntegrationError } from '../../utils/integrationHelpers.js';
import ExternalAccountDetails from '../../components/integrations/ExternalAccountDetails.jsx';
import IntegrationSettings from '../../components/integrations/IntegrationSettings.jsx';
import SyncHistoryTable from '../../components/integrations/SyncHistoryTable.jsx';
import IntegrationActivityTimeline from '../../components/integrations/IntegrationActivityTimeline.jsx';

export default function IntegrationDetailsPage() {
  const { connectionId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useOrganization();
  const { profile } = usePreferences();
  const isAdmin = !profile || profile.role === 'organization_admin';

  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getIntegrationDetails(connectionId);
      setDetails(data);
    } catch (err) {
      setError(extractIntegrationError(err, 'Unable to load integration details.'));
    } finally {
      setLoading(false);
    }
  }, [connectionId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleSaveSettings(payload) {
    setSaving(true);
    try {
      await updateIntegrationSettings(connectionId, payload);
      showToast('Configuration updated.', 'success');
      await load();
    } catch (err) {
      showToast(extractIntegrationError(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleTest() {
    setBusy(true);
    try {
      const res = await testIntegrationConnection(connectionId);
      showToast(`Verified ${res.account_name || 'provider'}.`, 'success');
      await load();
    } catch (err) {
      showToast(extractIntegrationError(err), 'error');
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function handleSync() {
    setBusy(true);
    try {
      await syncIntegrationNow(connectionId);
      showToast('Synchronization completed.', 'success');
      await load();
    } catch (err) {
      showToast(extractIntegrationError(err), 'error');
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function handleDisconnect() {
    setBusy(true);
    try {
      await disconnectIntegration(connectionId);
      showToast('Integration disconnected.', 'success');
      navigate('/integrations');
    } catch (err) {
      showToast(extractIntegrationError(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return <div className="h-64 animate-pulse rounded-xl bg-slate-200/70" />;
  }

  if (error || !details) {
    return (
      <div className="space-y-4">
        <Link to="/integrations" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Integration Center
        </Link>
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error || 'Integration not found.'}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link to="/integrations" className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900">
            <ArrowLeft className="h-3.5 w-3.5" />
            Integration Center
          </Link>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
            {details.provider_name}
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 capitalize">{details.category} integration</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy || details.status !== 'connected'}
            onClick={handleTest}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Test Connection
          </button>
          <button
            type="button"
            disabled={busy || details.status !== 'connected'}
            onClick={handleSync}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
            Sync Now
          </button>
          {isAdmin && details.status === 'connected' ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleDisconnect}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
            >
              <Unplug className="h-3.5 w-3.5" />
              Disconnect
            </button>
          ) : null}
        </div>
      </header>

      <ExternalAccountDetails connection={details} />
      {isAdmin ? (
        <IntegrationSettings connection={details} saving={saving} onSave={handleSaveSettings} />
      ) : null}

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Synchronization History</h2>
        <SyncHistoryTable logs={details.sync_history || []} />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Recent Activity</h2>
        <IntegrationActivityTimeline items={details.recent_activities || []} />
      </section>
    </div>
  );
}
