import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, AlertTriangle, RefreshCw, Search, Webhook } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import { usePreferences } from '../../context/PreferencesContext.jsx';
import {
  disconnectIntegration,
  listAvailableIntegrations,
  listIntegrations,
  syncIntegrationNow,
  testIntegrationConnection,
} from '../../services/integrationService.js';
import {
  extractIntegrationError,
  filterIntegrations,
  formatTimestamp,
} from '../../utils/integrationHelpers.js';
import IntegrationGrid from '../../components/integrations/IntegrationGrid.jsx';
import ConfirmDialog from '../../components/organization/ConfirmDialog.jsx';

export default function IntegrationCenterPage() {
  const { activeOrgId, showToast } = useOrganization();
  const { profile } = usePreferences();
  const isAdmin = !profile || profile.role === 'organization_admin';

  const [catalog, setCatalog] = useState([]);
  const [categories, setCategories] = useState([]);
  const [summary, setSummary] = useState(null);
  const [encryptionConfigured, setEncryptionConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [category, setCategory] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [disconnectTarget, setDisconnectTarget] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [avail, active] = await Promise.all([
        listAvailableIntegrations(activeOrgId),
        listIntegrations(activeOrgId),
      ]);
      setCatalog(avail?.results || []);
      setCategories(avail?.categories || []);
      setSummary(active?.summary || null);
      setEncryptionConfigured(avail?.encryption_key_configured !== false);
    } catch (err) {
      setError(extractIntegrationError(err, 'Unable to load integrations.'));
    } finally {
      setLoading(false);
    }
  }, [activeOrgId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const filtered = useMemo(
    () => filterIntegrations(catalog, { category, status: statusFilter, query }),
    [catalog, category, statusFilter, query]
  );

  async function handleTest(connectionId) {
    setBusyId(connectionId);
    try {
      const res = await testIntegrationConnection(connectionId);
      showToast(`Connection verified for ${res.account_name || 'provider'}.`, 'success');
      await loadAll();
    } catch (err) {
      showToast(extractIntegrationError(err), 'error');
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  async function handleSync(connectionId) {
    setBusyId(connectionId);
    try {
      await syncIntegrationNow(connectionId);
      showToast('Synchronization completed.', 'success');
      await loadAll();
    } catch (err) {
      showToast(extractIntegrationError(err), 'error');
      await loadAll();
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDisconnect() {
    if (!disconnectTarget) return;
    setBusyId(disconnectTarget.id);
    try {
      await disconnectIntegration(disconnectTarget.id);
      showToast(`${disconnectTarget.name} disconnected.`, 'success');
      setDisconnectTarget(null);
      await loadAll();
    } catch (err) {
      showToast(extractIntegrationError(err), 'error');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Integration Center
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Connect external calendars, email, messaging, developer tools, storage, and signed webhooks.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/integrations/webhooks"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Webhook className="h-3.5 w-3.5" aria-hidden="true" />
            Webhooks
          </Link>
          <Link
            to="/integrations/activity"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            Activity Log
          </Link>
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </header>

      {!encryptionConfigured ? (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
          <div>
            <p className="font-semibold">Ephemeral encryption key active</p>
            <p className="mt-0.5 text-amber-800">
              Set <span className="font-mono">INTEGRATION_ENCRYPTION_KEY</span> in server environment
              secrets so encrypted OAuth tokens and webhook secrets survive server restarts.
            </p>
          </div>
        </div>
      ) : null}

      {error ? (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {summary ? (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Available Services</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{summary.available}</p>
            <p className="mt-1 text-xs text-slate-500">
              {summary.configured} configured · {summary.not_configured} need env vars
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Connected</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">{summary.connected}</p>
            <p className="mt-1 text-xs text-slate-500">{summary.disconnected} disconnected</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Errors &amp; Alerts</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-rose-600">{summary.errors}</p>
            <p className="mt-1 text-xs text-slate-500">
              Last failed sync: {formatTimestamp(summary.last_failed_sync)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Outgoing Webhooks</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{summary.webhooks}</p>
            <p className="mt-1 text-xs text-slate-500">
              Last sync: {formatTimestamp(summary.last_successful_sync)}
            </p>
          </div>
        </section>
      ) : null}

      <section className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search integrations…"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700"
          aria-label="Filter by category"
        >
          <option value="all">All Categories</option>
          {categories
            .filter((c) => c.id !== 'webhooks' && c.id !== 'automation')
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700"
          aria-label="Filter by status"
        >
          <option value="all">All Statuses</option>
          <option value="connected">Connected</option>
          <option value="disconnected">Disconnected</option>
          <option value="not_configured">Setup Required</option>
          <option value="error">Connection Error</option>
        </select>
      </section>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-52 animate-pulse rounded-xl bg-slate-200/70" />
          ))}
        </div>
      ) : (
        <IntegrationGrid
          items={filtered}
          orgId={activeOrgId}
          isAdmin={isAdmin}
          busyId={busyId}
          onConnected={() => {
            showToast('Account connected and verified.', 'success');
            loadAll();
          }}
          onError={(msg) => showToast(msg, 'error')}
          onTest={handleTest}
          onSync={handleSync}
          onDisconnect={(id, name) => setDisconnectTarget({ id, name })}
        />
      )}

      <ConfirmDialog
        open={Boolean(disconnectTarget)}
        title={`Disconnect ${disconnectTarget?.name || 'Integration'}?`}
        description="Stored encrypted tokens will be cleared and revoked where supported by the provider. Existing TeamFlow tasks, projects, and meetings will be preserved."
        confirmLabel="Disconnect"
        tone="danger"
        loading={busyId === disconnectTarget?.id}
        onCancel={() => setDisconnectTarget(null)}
        onConfirm={confirmDisconnect}
      />
    </div>
  );
}
