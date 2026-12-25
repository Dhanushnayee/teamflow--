import { Link } from 'react-router-dom';
import {
  Calendar,
  Cloud,
  Code2,
  Mail,
  MessageSquare,
  RefreshCw,
  Settings,
  Unplug,
  Zap,
} from 'lucide-react';
import IntegrationStatus from './IntegrationStatus.jsx';
import OAuthConnectButton from './OAuthConnectButton.jsx';
import { formatTimestamp } from '../../utils/integrationHelpers.js';

const CATEGORY_ICON = {
  calendar: Calendar,
  email: Mail,
  communication: MessageSquare,
  developer: Code2,
  storage: Cloud,
  automation: Zap,
};

export default function IntegrationCard({
  item,
  orgId,
  isAdmin = true,
  busyId = null,
  onConnected,
  onError,
  onTest,
  onSync,
  onDisconnect,
}) {
  const Icon = CATEGORY_ICON[item.category] || Zap;
  const isConnected = item.status === 'connected';
  const isConfigured = Boolean(item.configured);
  const connectionId = item.connection_id || item.id;
  const hasConnection = Boolean(connectionId && typeof connectionId === 'number');
  const isBusy = busyId === connectionId;

  return (
    <article className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-5 transition-shadow hover:shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-slate-900">
              {item.name || item.provider_name}
            </h3>
            <p className="truncate text-xs capitalize text-slate-500">{item.category}</p>
          </div>
        </div>
        <IntegrationStatus status={item.status} />
      </div>

      <p className="mt-3 text-xs leading-relaxed text-slate-600">{item.description}</p>

      <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <div className="flex items-center justify-between gap-2">
          <span>Account</span>
          <span className="truncate font-medium text-slate-700">
            {item.external_account_name || 'Not linked'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span>Last sync</span>
          <span className="tabular-nums text-slate-700">
            {formatTimestamp(item.last_synced_at)}
          </span>
        </div>
        {!isConfigured && Array.isArray(item.missing_env) && item.missing_env.length > 0 ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-800">
            Missing server config: <span className="font-mono">{item.missing_env.join(', ')}</span>
          </p>
        ) : null}
        {item.last_error ? (
          <p className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-700">
            {item.last_error}
          </p>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 pt-1 mt-auto">
        {!isConnected && isAdmin ? (
          <OAuthConnectButton
            provider={item.provider}
            orgId={orgId}
            disabled={!isConfigured}
            label={isConfigured ? 'Connect' : 'Configure env first'}
            onConnected={onConnected}
            onError={onError}
          />
        ) : null}

        {hasConnection ? (
          <>
            <Link
              to={`/integrations/${connectionId}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              Configure
            </Link>
            {isConnected ? (
              <>
                <button
                  type="button"
                  onClick={() => onTest?.(connectionId)}
                  disabled={isBusy}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                >
                  Test
                </button>
                <button
                  type="button"
                  onClick={() => onSync?.(connectionId)}
                  disabled={isBusy}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} aria-hidden="true" />
                  Sync
                </button>
                {isAdmin ? (
                  <button
                    type="button"
                    onClick={() => onDisconnect?.(connectionId, item.name || item.provider_name)}
                    disabled={isBusy}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                  >
                    <Unplug className="h-3.5 w-3.5" aria-hidden="true" />
                    Disconnect
                  </button>
                ) : null}
              </>
            ) : null}
          </>
        ) : (
          <span className="text-[11px] text-slate-400">
            {item.required_scopes?.length || 0} scoped permissions
          </span>
        )}
      </div>
    </article>
  );
}
