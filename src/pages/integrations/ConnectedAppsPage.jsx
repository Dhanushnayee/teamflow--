import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import {
  disconnectIntegration,
  listIntegrations,
  syncIntegrationNow,
  testIntegrationConnection,
} from '../../services/integrationService.js';
import { extractIntegrationError } from '../../utils/integrationHelpers.js';
import IntegrationGrid from '../../components/integrations/IntegrationGrid.jsx';

export default function ConnectedAppsPage() {
  const { activeOrgId, showToast } = useOrganization();
  const { profile } = usePreferences();
  const isAdmin = !profile || profile.role === 'organization_admin';

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await listIntegrations(activeOrgId);
      setItems((data?.results || []).filter((r) => r.status === 'connected' || r.status === 'error'));
    } catch (err) {
      setError(extractIntegrationError(err, 'Unable to load connected apps.'));
    } finally {
      setLoading(false);
    }
  }, [activeOrgId]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleTest(id) {
    setBusyId(id);
    try {
      const res = await testIntegrationConnection(id);
      showToast(`Verified ${res.account_name || 'connection'}.`, 'success');
      await load();
    } catch (err) {
      showToast(extractIntegrationError(err), 'error');
      await load();
    } finally {
      setBusyId(null);
    }
  }

  async function handleSync(id) {
    setBusyId(id);
    try {
      await syncIntegrationNow(id);
      showToast('Synchronization completed.', 'success');
      await load();
    } catch (err) {
      showToast(extractIntegrationError(err), 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDisconnect(id, name) {
    setBusyId(id);
    try {
      await disconnectIntegration(id);
      showToast(`${name} disconnected.`, 'success');
      await load();
    } catch (err) {
      showToast(extractIntegrationError(err), 'error');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Connected Apps
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Active and errored external service connections for your organization.
          </p>
        </div>
        <Link
          to="/integrations"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Browse Catalog
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </header>

      {error ? (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="h-44 animate-pulse rounded-xl bg-slate-200/70" />
      ) : (
        <IntegrationGrid
          items={items}
          orgId={activeOrgId}
          isAdmin={isAdmin}
          busyId={busyId}
          emptyMessage="No external apps are connected yet. Configure provider credentials and connect from the Integration Center."
          onTest={handleTest}
          onSync={handleSync}
          onDisconnect={handleDisconnect}
          onError={(msg) => showToast(msg, 'error')}
        />
      )}
    </div>
  );
}
