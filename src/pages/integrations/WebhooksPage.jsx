import { useCallback, useEffect, useState } from 'react';
import { Copy, KeyRound, Plus, Power, Trash2 } from 'lucide-react';
import { useOrganization } from '../../context/OrganizationContext.jsx';
import {
  createWebhook,
  deleteWebhook,
  listWebhookDeliveries,
  listWebhooks,
  retryWebhookDeliveries,
  rotateWebhookSecret,
  updateWebhook,
} from '../../services/integrationService.js';
import { extractIntegrationError, formatTimestamp } from '../../utils/integrationHelpers.js';
import WebhookForm from '../../components/integrations/WebhookForm.jsx';
import WebhookDeliveryTable from '../../components/integrations/WebhookDeliveryTable.jsx';
import ConfirmDialog from '../../components/organization/ConfirmDialog.jsx';

export default function WebhooksPage() {
  const { activeOrgId, showToast } = useOrganization();
  const [webhooks, setWebhooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [revealedSecret, setRevealedSecret] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [deliveries, setDeliveries] = useState([]);
  const [retrying, setRetrying] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadWebhooks = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await listWebhooks(activeOrgId);
      setWebhooks(data?.results || []);
    } catch (err) {
      setError(extractIntegrationError(err, 'Unable to load webhooks.'));
    } finally {
      setLoading(false);
    }
  }, [activeOrgId]);

  useEffect(() => {
    loadWebhooks();
  }, [loadWebhooks]);

  const loadDeliveries = useCallback(async (id) => {
    if (!id) return;
    try {
      const data = await listWebhookDeliveries(id);
      setDeliveries(data?.results || []);
    } catch (err) {
      showToast(extractIntegrationError(err), 'error');
    }
  }, [showToast]);

  async function handleCreate(payload) {
    setSubmitting(true);
    try {
      const created = await createWebhook(activeOrgId, payload);
      setRevealedSecret({ name: created.name, secret: created.signing_secret_once });
      setShowForm(false);
      showToast('Webhook endpoint created.', 'success');
      await loadWebhooks();
    } catch (err) {
      showToast(extractIntegrationError(err), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggle(wh) {
    try {
      await updateWebhook(wh.id, { enabled: !wh.enabled });
      showToast(wh.enabled ? 'Webhook paused.' : 'Webhook enabled.', 'success');
      await loadWebhooks();
    } catch (err) {
      showToast(extractIntegrationError(err), 'error');
    }
  }

  async function handleRotate(wh) {
    try {
      const updated = await rotateWebhookSecret(wh.id);
      setRevealedSecret({ name: updated.name, secret: updated.signing_secret_once });
      showToast('Signing secret rotated.', 'success');
      await loadWebhooks();
    } catch (err) {
      showToast(extractIntegrationError(err), 'error');
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await deleteWebhook(deleteTarget.id);
      if (selectedId === deleteTarget.id) {
        setSelectedId(null);
        setDeliveries([]);
      }
      setDeleteTarget(null);
      showToast('Webhook deleted.', 'success');
      await loadWebhooks();
    } catch (err) {
      showToast(extractIntegrationError(err), 'error');
    }
  }

  async function handleRetry(deliveryId) {
    if (!selectedId) return;
    setRetrying(true);
    try {
      const res = await retryWebhookDeliveries(selectedId, deliveryId);
      showToast(`Retried ${res.retried_count} delivery attempt(s).`, 'success');
      await loadDeliveries(selectedId);
    } catch (err) {
      showToast(extractIntegrationError(err), 'error');
    } finally {
      setRetrying(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Webhooks
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage signed HTTPS event endpoints, rotate secrets, inspect deliveries, and retry failures.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          New Webhook
        </button>
      </header>

      {revealedSecret ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold">Signing secret for {revealedSecret.name} (shown once)</p>
              <p className="mt-1 text-amber-800">
                Store this secret securely now. It is encrypted at rest and will not be shown again.
              </p>
              <code className="mt-2 block break-all rounded-lg border border-amber-200 bg-white px-3 py-2 font-mono text-[11px] text-slate-900">
                {revealedSecret.secret}
              </code>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(revealedSecret.secret);
                  showToast('Secret copied to clipboard.', 'success');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-amber-900 hover:bg-amber-100 cursor-pointer"
              >
                <Copy className="h-3 w-3" />
                Copy
              </button>
              <button
                type="button"
                onClick={() => setRevealedSecret(null)}
                className="rounded-lg px-2 py-1.5 text-[11px] font-medium text-amber-800 hover:bg-amber-100 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {showForm ? (
        <WebhookForm
          submitting={submitting}
          onSubmit={handleCreate}
          onCancel={() => setShowForm(false)}
        />
      ) : null}

      {error ? (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="h-44 animate-pulse rounded-xl bg-slate-200/70" />
      ) : webhooks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No outgoing webhooks configured yet. Create an endpoint to receive signed TeamFlow events.
        </div>
      ) : (
        <div className="space-y-3">
          {webhooks.map((wh) => (
            <div
              key={wh.id}
              className={`rounded-xl border bg-white p-5 transition-colors ${
                selectedId === wh.id ? 'border-slate-900' : 'border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h2 className="text-sm font-semibold text-slate-900">{wh.name}</h2>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                        wh.enabled
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-slate-100 text-slate-600'
                      }`}
                    >
                      {wh.enabled ? 'Active' : 'Paused'}
                    </span>
                  </div>
                  <p className="mt-1 truncate font-mono text-xs text-slate-500">{wh.destination_url}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(wh.subscribed_events || []).map((ev) => (
                      <span
                        key={ev}
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] text-slate-600"
                      >
                        {ev}
                      </span>
                    ))}
                  </div>
                  <p className="mt-2 text-[11px] text-slate-400">
                    Secret: <span className="font-mono">{wh.secret_preview}</span> · Last delivery:{' '}
                    {formatTimestamp(wh.last_delivery_at)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(wh.id);
                      loadDeliveries(wh.id);
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Deliveries
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggle(wh)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <Power className="h-3.5 w-3.5" />
                    {wh.enabled ? 'Pause' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRotate(wh)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Rotate Secret
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(wh)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedId ? (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">Delivery History</h2>
          <WebhookDeliveryTable
            deliveries={deliveries}
            onRetry={handleRetry}
            retrying={retrying}
          />
        </section>
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete webhook "${deleteTarget?.name || ''}"?`}
        description="TeamFlow will stop sending event payloads to this destination URL."
        confirmLabel="Delete Webhook"
        tone="danger"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
