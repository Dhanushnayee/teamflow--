import IntegrationStatus from './IntegrationStatus.jsx';
import { formatTimestamp } from '../../utils/integrationHelpers.js';

export default function ExternalAccountDetails({ connection }) {
  if (!connection) return null;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Account &amp; OAuth Details</h2>
          <p className="text-xs text-slate-500">
            Tokens remain encrypted on the server and are never exposed to the browser.
          </p>
        </div>
        <IntegrationStatus status={connection.status} />
      </div>

      <dl className="mt-4 grid gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <dt className="text-slate-500">Provider</dt>
          <dd className="mt-1 font-medium text-slate-900">{connection.provider_name}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Connected Account</dt>
          <dd className="mt-1 font-medium text-slate-900">
            {connection.external_account_name || 'Not connected'}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Last Synchronized</dt>
          <dd className="mt-1 tabular-nums text-slate-900">
            {formatTimestamp(connection.last_synced_at)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Refresh Token</dt>
          <dd className="mt-1 text-slate-900">
            {connection.has_refresh_token ? 'Stored (encrypted)' : 'Not available'}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Token Expires</dt>
          <dd className="mt-1 tabular-nums text-slate-900">
            {formatTimestamp(connection.token_expires_at)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Synced Resource Mappings</dt>
          <dd className="mt-1 tabular-nums text-slate-900">{connection.mappings_count ?? 0}</dd>
        </div>
      </dl>

      {Array.isArray(connection.granted_scopes) && connection.granted_scopes.length > 0 ? (
        <div className="mt-4 border-t border-slate-100 pt-3">
          <p className="text-xs font-medium text-slate-700">Granted Scopes</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {connection.granted_scopes.map((scope) => (
              <span
                key={scope}
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-600"
              >
                {scope}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {Array.isArray(connection.limitations) && connection.limitations.length > 0 ? (
        <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <p className="font-medium">Provider notes &amp; limitations</p>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-amber-800">
            {connection.limitations.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
