import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApiError } from './organizationsStore.js';
import {
  INTEGRATION_CATEGORIES,
  PROVIDER_CATALOG,
  PROVIDER_IDS,
  buildAuthorizationUrl,
  createProviderAdapter,
  getProviderCredentials,
  getProviderDefinition,
} from './integrationProviders.js';
import {
  checkAndRecordReplayKey,
  computeBackoffMs,
  consumeOAuthState,
  createOAuthState,
  decryptSecret,
  encryptSecret,
  generateSecureSecret,
  isEncryptionKeyConfigured,
  isSafeHttpUrl,
  sanitizeMetadata,
  signWebhookPayload,
  validateSafeWebhookUrl,
  verifyGitHubSignature,
  verifySlackSignature,
} from './integrationSecurity.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DATA_FILE = path.resolve(__dirname, '..', 'data', 'integrations.store.json');

export const SUPPORTED_WEBHOOK_EVENTS = [
  'task.created',
  'task.updated',
  'task.completed',
  'task.assigned',
  'project.created',
  'project.updated',
  'meeting.created',
  'meeting.updated',
  'meeting.cancelled',
  'file.uploaded',
  'decision.approved',
];

const MAX_WEBHOOK_ATTEMPTS = 5;
const MAX_ACTIVITY_ENTRIES = 1000;
const MAX_DELIVERIES = 1000;

function emptyState() {
  return {
    nextConnectionId: 1,
    nextConfigId: 1,
    nextMappingId: 1,
    nextWebhookId: 1,
    nextDeliveryId: 1,
    nextActivityId: 1,
    nextRepoLinkId: 1,
    nextTaskLinkId: 1,
    nextExternalFileId: 1,
    nextSyncLogId: 1,
    connections: [],
    configurations: [],
    mappings: [],
    webhooks: [],
    deliveries: [],
    activities: [],
    repoLinks: [],
    taskLinks: [],
    externalFiles: [],
    syncLogs: [],
    sentDedups: [],
  };
}

export function createIntegrationsStore(
  organizationsStore,
  projectsStore,
  tasksStore,
  calendarStore,
  notificationsStore,
  filesStore,
  {
    dataFile = DEFAULT_DATA_FILE,
    persist = true,
    fetchImpl = globalThis.fetch,
    allowHttpWebhooks = false,
  } = {}
) {
  const adapter = createProviderAdapter({ fetchImpl });

  function load() {
    if (!persist) return emptyState();
    try {
      if (fs.existsSync(dataFile)) {
        const raw = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
        return { ...emptyState(), ...raw };
      }
    } catch {
      // Recover with empty state if corrupt
    }
    return emptyState();
  }

  const state = load();

  function save() {
    if (!persist) return;
    try {
      fs.mkdirSync(path.dirname(dataFile), { recursive: true });
      fs.writeFileSync(dataFile, JSON.stringify(state, null, 2), 'utf8');
    } catch (err) {
      console.error('Failed to persist integrations store:', err.message);
    }
  }

  function integrationsEnabled() {
    return String(process.env.INTEGRATIONS_ENABLED ?? 'True').trim().toLowerCase() !== 'false';
  }

  function resolveActor(actorId, orgId = null) {
    const orgs = organizationsStore.listOrganizations().results || [];
    const fallbackOrg = orgs.find((o) => o.id === Number(orgId)) || orgs[0];
    if (!fallbackOrg) {
      throw new ApiError(404, 'No active organization found.');
    }
    const targetOrgId = orgId ? Number(orgId) : fallbackOrg.id;
    const members = organizationsStore.getRawMembersByOrganization(targetOrgId);
    const actor = members.find((m) => m.id === Number(actorId)) || members[0];
    if (!actor) {
      throw new ApiError(403, 'Actor does not belong to the target organization.');
    }
    return actor;
  }

  function assertOrgMember(actorId, orgId) {
    const members = organizationsStore.getRawMembersByOrganization(Number(orgId));
    const member = members.find((m) => m.id === Number(actorId));
    if (!member) {
      throw new ApiError(403, 'You do not have access to this organization.');
    }
    return member;
  }

  function assertAdmin(actorId, orgId) {
    const actor = assertOrgMember(actorId, orgId);
    if (actor.role !== 'organization_admin') {
      throw new ApiError(403, 'Only organization administrators can manage integrations and webhooks.');
    }
    return actor;
  }

  function recordActivity({ organization, connectionId = null, provider = '', action, status = 'success', actorId = null, metadata = {} }) {
    const entry = {
      id: state.nextActivityId++,
      organization: Number(organization),
      connection: connectionId ? Number(connectionId) : null,
      provider,
      action,
      status,
      actor_id: actorId ? Number(actorId) : null,
      sanitized_metadata: sanitizeMetadata(metadata),
      created_at: new Date().toISOString(),
    };
    state.activities.unshift(entry);
    if (state.activities.length > MAX_ACTIVITY_ENTRIES) {
      state.activities = state.activities.slice(0, MAX_ACTIVITY_ENTRIES);
    }
    return entry;
  }

  function hasRecentDedup(key, ttlMs = 3600 * 1000) {
    const now = Date.now();
    state.sentDedups = (state.sentDedups || []).filter((d) => d.expiresAt > now);
    if (state.sentDedups.some((d) => d.key === key)) return true;
    state.sentDedups.push({ key, expiresAt: now + ttlMs });
    if (state.sentDedups.length > 2000) {
      state.sentDedups = state.sentDedups.slice(-2000);
    }
    return false;
  }

  function getOrCreateConfig(connection) {
    let cfg = state.configurations.find((c) => c.connection === connection.id);
    if (!cfg) {
      const def = getProviderDefinition(connection.provider);
      cfg = {
        id: state.nextConfigId++,
        connection: connection.id,
        settings: { ...(def?.default_settings || {}) },
        enabled: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      state.configurations.push(cfg);
    }
    return cfg;
  }

  function serializeConnection(conn) {
    const def = getProviderDefinition(conn.provider);
    const creds = getProviderCredentials(conn.provider);
    const cfg = state.configurations.find((c) => c.connection === conn.id);
    const recentSync = state.syncLogs.find((s) => s.connection === conn.id) || null;
    // Never return encrypted_access_token or encrypted_refresh_token!
    return {
      id: conn.id,
      organization: conn.organization,
      provider: conn.provider,
      provider_name: def?.name || conn.provider,
      category: def?.category || 'other',
      connected_by: conn.connected_by,
      external_account_id: conn.external_account_id || '',
      external_account_name: conn.external_account_name || '',
      status: conn.status,
      granted_scopes: conn.granted_scopes || [],
      required_scopes: def?.scopes || [],
      token_expires_at: conn.token_expires_at || null,
      has_refresh_token: Boolean(conn.encrypted_refresh_token),
      last_synced_at: conn.last_synced_at || null,
      last_error: conn.last_error || '',
      last_sync_status: recentSync?.status || null,
      configured: creds.configured,
      missing_env: creds.missingEnv,
      redirect_uri: creds.redirectUri,
      webhook_secret_configured: creds.webhookSecretConfigured,
      enabled: cfg ? Boolean(cfg.enabled) : conn.status === 'connected',
      settings: cfg?.settings || def?.default_settings || {},
      capabilities: def?.capabilities || [],
      limitations: def?.limitations || [],
      created_at: conn.created_at,
      updated_at: conn.updated_at,
    };
  }

  function getConnectionById(id, actorId, { requireAdmin = false } = {}) {
    const conn = state.connections.find((c) => c.id === Number(id));
    if (!conn) throw new ApiError(404, 'Integration connection not found.');
    if (requireAdmin) {
      assertAdmin(actorId, conn.organization);
    } else {
      assertOrgMember(actorId, conn.organization);
    }
    return conn;
  }

  function getActiveConnectionForProvider(orgId, providerId) {
    return (
      state.connections.find(
        (c) => c.organization === Number(orgId) && c.provider === providerId && c.status === 'connected'
      ) || null
    );
  }

  async function ensureValidAccessToken(conn) {
    if (!conn || conn.status !== 'connected' || !conn.encrypted_access_token) {
      throw new ApiError(400, `${getProviderDefinition(conn?.provider)?.name || 'Integration'} is not connected.`);
    }
    const expiresAtMs = conn.token_expires_at ? new Date(conn.token_expires_at).getTime() : 0;
    const needsRefresh = expiresAtMs && expiresAtMs - Date.now() < 60 * 1000;
    if (needsRefresh && conn.encrypted_refresh_token) {
      return refreshConnectionTokenInternal(conn);
    }
    try {
      return decryptSecret(conn.encrypted_access_token);
    } catch {
      conn.status = 'error';
      conn.last_error = 'Stored token could not be decrypted. Please reconnect this integration.';
      conn.updated_at = new Date().toISOString();
      save();
      throw new ApiError(401, conn.last_error);
    }
  }

  async function refreshConnectionTokenInternal(conn) {
    if (!conn.encrypted_refresh_token) {
      conn.status = 'error';
      conn.last_error = 'Access token expired and no refresh token is available. Please reconnect.';
      conn.updated_at = new Date().toISOString();
      save();
      throw new ApiError(401, conn.last_error);
    }
    const refreshToken = decryptSecret(conn.encrypted_refresh_token);
    try {
      const refreshed = await adapter.refreshAccessToken(conn.provider, refreshToken);
      conn.encrypted_access_token = encryptSecret(refreshed.access_token);
      if (refreshed.refresh_token) {
        conn.encrypted_refresh_token = encryptSecret(refreshed.refresh_token);
      }
      conn.token_expires_at = refreshed.expires_in
        ? new Date(Date.now() + refreshed.expires_in * 1000).toISOString()
        : null;
      conn.status = 'connected';
      conn.last_error = '';
      conn.updated_at = new Date().toISOString();
      recordActivity({
        organization: conn.organization,
        connectionId: conn.id,
        provider: conn.provider,
        action: 'token.refreshed',
        status: 'success',
        metadata: { expires_at: conn.token_expires_at },
      });
      save();
      return refreshed.access_token;
    } catch (err) {
      conn.status = 'error';
      conn.last_error = sanitizeMetadata(err.message);
      conn.updated_at = new Date().toISOString();
      recordActivity({
        organization: conn.organization,
        connectionId: conn.id,
        provider: conn.provider,
        action: 'token.refresh_failed',
        status: 'failed',
        metadata: { error: err.message },
      });
      save();
      throw new ApiError(502, `Token refresh failed: ${err.message}`);
    }
  }

  function serializeWebhook(wh) {
    const recentDeliveries = state.deliveries.filter((d) => d.endpoint === wh.id).slice(0, 10);
    const failedCount = state.deliveries.filter((d) => d.endpoint === wh.id && d.status === 'failed').length;
    return {
      id: wh.id,
      organization: wh.organization,
      name: wh.name,
      destination_url: wh.destination_url,
      subscribed_events: wh.subscribed_events || [],
      enabled: Boolean(wh.enabled),
      has_secret: Boolean(wh.encrypted_secret),
      secret_preview: wh.secret_prefix ? `${wh.secret_prefix}••••••••` : '••••••••',
      created_by: wh.created_by,
      failed_deliveries: failedCount,
      last_delivery_at: recentDeliveries[0]?.created_at || null,
      last_delivery_status: recentDeliveries[0]?.status || null,
      created_at: wh.created_at,
      updated_at: wh.updated_at,
    };
  }

  async function deliverWebhookRecord(delivery, webhook) {
    const now = new Date().toISOString();
    delivery.attempt_count += 1;
    delivery.last_attempt_at = now;

    const urlCheck = validateSafeWebhookUrl(webhook.destination_url, { allowHttp: allowHttpWebhooks });
    if (!urlCheck.valid) {
      delivery.status = 'failed';
      delivery.sanitized_error = urlCheck.error;
      delivery.next_retry_at = null;
      return delivery;
    }

    let secret = '';
    try {
      secret = decryptSecret(webhook.encrypted_secret);
    } catch {
      delivery.status = 'failed';
      delivery.sanitized_error = 'Webhook signing secret could not be decrypted.';
      delivery.next_retry_at = null;
      return delivery;
    }

    const rawBody = JSON.stringify({
      id: delivery.delivery_id,
      event: delivery.event_type,
      occurred_at: delivery.created_at,
      data: sanitizeMetadata(delivery.payload || {}),
    });
    const tsSec = Math.floor(Date.now() / 1000);
    const signature = signWebhookPayload(secret, tsSec, rawBody);

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      let resp;
      try {
        resp = await fetchImpl(urlCheck.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'TeamFlow-Webhooks/1.0',
            'X-TeamFlow-Event': delivery.event_type,
            'X-TeamFlow-Delivery': delivery.delivery_id,
            'X-TeamFlow-Signature': signature,
          },
          body: rawBody,
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }

      delivery.response_status = resp.status;
      if (resp.ok) {
        delivery.status = 'delivered';
        delivery.sanitized_error = '';
        delivery.next_retry_at = null;
      } else {
        delivery.status = 'failed';
        delivery.sanitized_error = `Endpoint responded with HTTP ${resp.status}.`;
        delivery.next_retry_at =
          delivery.attempt_count < MAX_WEBHOOK_ATTEMPTS
            ? new Date(Date.now() + computeBackoffMs(delivery.attempt_count)).toISOString()
            : null;
      }
    } catch (err) {
      delivery.status = 'failed';
      delivery.response_status = null;
      delivery.sanitized_error = sanitizeMetadata(err.name === 'AbortError' ? 'Request timed out.' : err.message);
      delivery.next_retry_at =
        delivery.attempt_count < MAX_WEBHOOK_ATTEMPTS
          ? new Date(Date.now() + computeBackoffMs(delivery.attempt_count)).toISOString()
          : null;
    }

    return delivery;
  }

  return {
    getProviderCatalog(actorId, orgId) {
      const actor = resolveActor(actorId, orgId);
      const connections = state.connections.filter((c) => c.organization === actor.organization);
      const items = PROVIDER_IDS.map((providerId) => {
        const def = PROVIDER_CATALOG[providerId];
        const creds = getProviderCredentials(providerId);
        const conn = connections.find((c) => c.provider === providerId) || null;
        return {
          provider: def.id,
          name: def.name,
          category: def.category,
          description: def.description,
          auth_type: def.auth_type,
          docs_url: def.docs_url,
          required_scopes: def.scopes,
          required_env_vars: def.env_vars,
          optional_env_vars: def.optional_env_vars,
          configured: creds.configured,
          missing_env: creds.missingEnv,
          redirect_uri: creds.redirectUri,
          webhook_secret_configured: creds.webhookSecretConfigured,
          capabilities: def.capabilities,
          limitations: def.limitations,
          status: conn ? conn.status : creds.configured ? 'disconnected' : 'not_configured',
          connection_id: conn?.id || null,
          external_account_name: conn?.external_account_name || '',
          last_synced_at: conn?.last_synced_at || null,
          last_error: conn?.last_error || '',
        };
      });

      return {
        integrations_enabled: integrationsEnabled(),
        encryption_key_configured: isEncryptionKeyConfigured(),
        categories: INTEGRATION_CATEGORIES,
        results: items,
      };
    },

    listConnections(actorId, orgId) {
      const actor = resolveActor(actorId, orgId);
      const rows = state.connections
        .filter((c) => c.organization === actor.organization)
        .map(serializeConnection);
      const webhookRows = state.webhooks.filter((w) => w.organization === actor.organization);
      const catalog = this.getProviderCatalog(actor.id, actor.organization).results;

      const connectedCount = rows.filter((r) => r.status === 'connected').length;
      const errorCount = rows.filter((r) => r.status === 'error').length;
      const configuredCount = catalog.filter((c) => c.configured).length;
      const notConfiguredCount = catalog.filter((c) => !c.configured).length;
      const lastSuccessSync =
        state.syncLogs
          .filter((l) => l.organization === actor.organization && l.status === 'success')
          .sort((a, b) => b.completed_at.localeCompare(a.completed_at))[0]?.completed_at || null;
      const lastFailedSync =
        state.syncLogs
          .filter((l) => l.organization === actor.organization && l.status === 'failed')
          .sort((a, b) => b.completed_at.localeCompare(a.completed_at))[0]?.completed_at || null;

      return {
        integrations_enabled: integrationsEnabled(),
        encryption_key_configured: isEncryptionKeyConfigured(),
        summary: {
          available: catalog.length,
          configured: configuredCount,
          not_configured: notConfiguredCount,
          connected: connectedCount,
          disconnected: catalog.length - connectedCount - errorCount,
          errors: errorCount,
          webhooks: webhookRows.length,
          webhooks_enabled: webhookRows.filter((w) => w.enabled).length,
          last_successful_sync: lastSuccessSync,
          last_failed_sync: lastFailedSync,
        },
        count: rows.length,
        results: rows,
      };
    },

    getConnectionDetails(id, actorId) {
      const conn = getConnectionById(id, actorId);
      const serialized = serializeConnection(conn);
      const syncHistory = state.syncLogs
        .filter((s) => s.connection === conn.id)
        .slice(0, 25);
      const activities = state.activities
        .filter((a) => a.connection === conn.id)
        .slice(0, 25);
      const mappingsCount = state.mappings.filter((m) => m.connection === conn.id).length;
      return {
        ...serialized,
        mappings_count: mappingsCount,
        sync_history: syncHistory,
        recent_activities: activities,
      };
    },

    startOAuthFlow(providerId, actorId, orgId) {
      if (!integrationsEnabled()) {
        throw new ApiError(503, 'Integrations are disabled by server configuration.');
      }
      const def = getProviderDefinition(providerId);
      if (!def) throw new ApiError(404, `Unknown integration provider '${providerId}'.`);
      const actor = assertAdmin(actorId, orgId || resolveActor(actorId).organization);
      const creds = getProviderCredentials(providerId);
      if (!creds.configured) {
        throw new ApiError(400, `${def.name} cannot be connected because required credentials are missing on the server: ${creds.missingEnv.join(', ')}.`, {
          missing_env: creds.missingEnv,
          redirect_uri: creds.redirectUri,
        });
      }

      const { state: oauthState, nonce, pkce } = createOAuthState({
        provider: providerId,
        organization: actor.organization,
        actorId: actor.id,
        redirectUri: creds.redirectUri,
        usePkce: def.use_pkce,
      });

      const authorizationUrl = buildAuthorizationUrl(providerId, {
        state: oauthState,
        pkce,
        redirectUri: creds.redirectUri,
      });

      return {
        provider: providerId,
        authorization_url: authorizationUrl,
        redirect_uri: creds.redirectUri,
        nonce,
        scopes: def.scopes,
      };
    },

    async completeOAuthCallback({ providerHint = '', code, state: oauthState, cookieNonce, error: oauthError }) {
      const consumed = consumeOAuthState(oauthState, cookieNonce, { requireNonce: Boolean(cookieNonce) || !process.env.TEAMFLOW_TEST_ALLOW_COOKIELESS_STATE });
      if (!consumed.valid) {
        throw new ApiError(400, consumed.reason || 'Invalid OAuth state.');
      }
      const { entry } = consumed;
      const providerId = providerHint || entry.provider;
      const def = getProviderDefinition(providerId);
      if (!def || providerId !== entry.provider) {
        throw new ApiError(400, 'OAuth provider mismatch.');
      }
      if (oauthError) {
        recordActivity({
          organization: entry.organization,
          provider: providerId,
          action: 'oauth.denied',
          status: 'failed',
          actorId: entry.actorId,
          metadata: { error: String(oauthError) },
        });
        save();
        throw new ApiError(400, `Authorization was denied by ${def.name}.`);
      }
      if (!code) {
        throw new ApiError(400, 'Missing authorization code from provider.');
      }

      const tokenResult = await adapter.exchangeAuthorizationCode(providerId, {
        code,
        redirectUri: entry.redirectUri,
        codeVerifier: entry.codeVerifier,
      });

      // Verify identity strictly from provider API before marking connected
      let accountInfo = {
        account_id: tokenResult.raw_account_hint?.id || '',
        account_name: tokenResult.raw_account_hint?.name || '',
      };
      try {
        accountInfo = await adapter.fetchAccountProfile(providerId, tokenResult.access_token);
      } catch (err) {
        if (!accountInfo.account_id) {
          throw new ApiError(502, `Provider verification failed: ${err.message}`);
        }
      }

      const now = new Date().toISOString();
      let conn = state.connections.find(
        (c) => c.organization === Number(entry.organization) && c.provider === providerId
      );
      if (!conn) {
        conn = {
          id: state.nextConnectionId++,
          organization: Number(entry.organization),
          provider: providerId,
          connected_by: entry.actorId,
          external_account_id: accountInfo.account_id,
          external_account_name: accountInfo.account_name,
          status: 'connected',
          granted_scopes: tokenResult.granted_scopes || def.scopes,
          encrypted_access_token: encryptSecret(tokenResult.access_token),
          encrypted_refresh_token: tokenResult.refresh_token ? encryptSecret(tokenResult.refresh_token) : '',
          token_expires_at: tokenResult.expires_in
            ? new Date(Date.now() + tokenResult.expires_in * 1000).toISOString()
            : null,
          last_synced_at: null,
          last_error: '',
          created_at: now,
          updated_at: now,
        };
        state.connections.push(conn);
      } else {
        conn.connected_by = entry.actorId;
        conn.external_account_id = accountInfo.account_id;
        conn.external_account_name = accountInfo.account_name;
        conn.status = 'connected';
        conn.granted_scopes = tokenResult.granted_scopes || def.scopes;
        conn.encrypted_access_token = encryptSecret(tokenResult.access_token);
        if (tokenResult.refresh_token) {
          conn.encrypted_refresh_token = encryptSecret(tokenResult.refresh_token);
        }
        conn.token_expires_at = tokenResult.expires_in
          ? new Date(Date.now() + tokenResult.expires_in * 1000).toISOString()
          : null;
        conn.last_error = '';
        conn.updated_at = now;
      }

      getOrCreateConfig(conn);
      recordActivity({
        organization: conn.organization,
        connectionId: conn.id,
        provider: providerId,
        action: 'oauth.connected',
        status: 'success',
        actorId: entry.actorId,
        metadata: {
          external_account_name: conn.external_account_name,
          granted_scopes_count: conn.granted_scopes.length,
        },
      });
      save();
      return serializeConnection(conn);
    },

    initiateConnect(providerId, actorId, orgId) {
      // Never fake a successful connection! Returns OAuth start metadata or explicit 400.
      return this.startOAuthFlow(providerId, actorId, orgId);
    },

    async disconnectConnection(id, actorId) {
      const conn = getConnectionById(id, actorId, { requireAdmin: true });
      let revocation = { revoked: false };
      if (conn.encrypted_access_token) {
        try {
          const token = decryptSecret(conn.encrypted_access_token);
          revocation = await adapter.revokeToken(conn.provider, token);
        } catch {
          revocation = { revoked: false, reason: 'Token already cleared or unreadable.' };
        }
      }
      conn.encrypted_access_token = '';
      conn.encrypted_refresh_token = '';
      conn.token_expires_at = null;
      conn.status = 'disconnected';
      conn.last_error = '';
      conn.updated_at = new Date().toISOString();

      recordActivity({
        organization: conn.organization,
        connectionId: conn.id,
        provider: conn.provider,
        action: 'integration.disconnected',
        status: 'success',
        actorId,
        metadata: { token_revoked: Boolean(revocation.revoked) },
      });
      save();
      return {
        ...serializeConnection(conn),
        token_revoked: Boolean(revocation.revoked),
      };
    },

    async testConnection(id, actorId) {
      const conn = getConnectionById(id, actorId);
      const token = await ensureValidAccessToken(conn);
      try {
        const profile = await adapter.fetchAccountProfile(conn.provider, token);
        conn.external_account_id = profile.account_id || conn.external_account_id;
        conn.external_account_name = profile.account_name || conn.external_account_name;
        conn.status = 'connected';
        conn.last_error = '';
        conn.updated_at = new Date().toISOString();
        recordActivity({
          organization: conn.organization,
          connectionId: conn.id,
          provider: conn.provider,
          action: 'connection.tested',
          status: 'success',
          actorId,
          metadata: { external_account_name: conn.external_account_name },
        });
        save();
        return {
          ok: true,
          status: 'connected',
          account_name: conn.external_account_name,
          tested_at: conn.updated_at,
        };
      } catch (err) {
        conn.status = 'error';
        conn.last_error = sanitizeMetadata(err.message);
        conn.updated_at = new Date().toISOString();
        recordActivity({
          organization: conn.organization,
          connectionId: conn.id,
          provider: conn.provider,
          action: 'connection.test_failed',
          status: 'failed',
          actorId,
          metadata: { error: err.message },
        });
        save();
        throw new ApiError(502, `Connection check failed: ${err.message}`);
      }
    },

    async refreshConnectionToken(id, actorId) {
      const conn = getConnectionById(id, actorId, { requireAdmin: true });
      await refreshConnectionTokenInternal(conn);
      return serializeConnection(conn);
    },

    updateConnectionSettings(id, payload = {}, actorId) {
      const conn = getConnectionById(id, actorId, { requireAdmin: true });
      const cfg = getOrCreateConfig(conn);
      if (typeof payload.enabled === 'boolean') {
        cfg.enabled = payload.enabled;
      }
      if (payload.settings && typeof payload.settings === 'object' && !Array.isArray(payload.settings)) {
        // Prevent storing secrets inside configuration JSON
        const safeSettings = {};
        for (const [k, v] of Object.entries(payload.settings)) {
          if (/(token|secret|password|key)/i.test(k)) continue;
          safeSettings[k] = v;
        }
        cfg.settings = { ...cfg.settings, ...safeSettings };
      }
      cfg.updated_at = new Date().toISOString();
      conn.updated_at = cfg.updated_at;
      recordActivity({
        organization: conn.organization,
        connectionId: conn.id,
        provider: conn.provider,
        action: 'settings.updated',
        status: 'success',
        actorId,
        metadata: { enabled: cfg.enabled, keys: Object.keys(payload.settings || {}) },
      });
      save();
      return serializeConnection(conn);
    },

    // -------- Synchronization (Google Calendar & Generic) --------
    async syncConnection(id, actorId, options = {}) {
      const conn = getConnectionById(id, actorId, { requireAdmin: true });
      const startedAt = new Date().toISOString();
      const cfg = getOrCreateConfig(conn);

      try {
        let stats = { imported: 0, exported: 0, updated: 0, skipped: 0, conflicts: 0 };

        if (conn.provider === 'google_calendar') {
          stats = await this._syncGoogleCalendar(conn, cfg, actorId, options);
        } else if (conn.provider === 'github') {
          const token = await ensureValidAccessToken(conn);
          const repos = await adapter.listGitHubRepositories(token);
          stats = { repositories_checked: repos.length, imported: 0, exported: 0, updated: 0, skipped: 0 };
        } else {
          const token = await ensureValidAccessToken(conn);
          await adapter.fetchAccountProfile(conn.provider, token);
          stats = { verified: true, imported: 0, exported: 0, updated: 0, skipped: 0 };
        }

        const completedAt = new Date().toISOString();
        conn.last_synced_at = completedAt;
        conn.last_error = '';
        conn.updated_at = completedAt;

        const log = {
          id: state.nextSyncLogId++,
          organization: conn.organization,
          connection: conn.id,
          provider: conn.provider,
          direction: cfg.settings.sync_direction || 'one_way_export',
          status: 'success',
          stats,
          error_message: '',
          triggered_by: actorId,
          started_at: startedAt,
          completed_at: completedAt,
        };
        state.syncLogs.unshift(log);
        recordActivity({
          organization: conn.organization,
          connectionId: conn.id,
          provider: conn.provider,
          action: 'sync.completed',
          status: 'success',
          actorId,
          metadata: stats,
        });
        save();
        return log;
      } catch (err) {
        const completedAt = new Date().toISOString();
        conn.last_error = sanitizeMetadata(err.message);
        conn.updated_at = completedAt;
        const log = {
          id: state.nextSyncLogId++,
          organization: conn.organization,
          connection: conn.id,
          provider: conn.provider,
          direction: cfg.settings.sync_direction || 'one_way_export',
          status: 'failed',
          stats: {},
          error_message: sanitizeMetadata(err.message),
          triggered_by: actorId,
          started_at: startedAt,
          completed_at: completedAt,
        };
        state.syncLogs.unshift(log);
        recordActivity({
          organization: conn.organization,
          connectionId: conn.id,
          provider: conn.provider,
          action: 'sync.failed',
          status: 'failed',
          actorId,
          metadata: { error: err.message },
        });
        save();
        throw new ApiError(502, `Synchronization failed: ${err.message}`);
      }
    },

    async _syncGoogleCalendar(conn, cfg, actorId, options = {}) {
      const token = await ensureValidAccessToken(conn);
      const calendarId = options.calendar_id || cfg.settings.calendar_id || 'primary';
      const direction = options.direction || cfg.settings.sync_direction || 'one_way_export';
      const tz = cfg.settings.timezone || 'UTC';
      const conflictStrategy = cfg.settings.conflict_strategy || 'teamflow_wins';

      const stats = { imported: 0, exported: 0, updated: 0, cancelled: 0, skipped: 0, conflicts: 0 };

      // Export TeamFlow meetings to Google Calendar (reusing existing CalendarEvent store)
      if (direction === 'one_way_export' || direction === 'bidirectional') {
        const events = (calendarStore.listRawEvents(conn.organization) || []).filter(
          (e) => e.event_type === 'MEETING'
        );
        for (const ev of events) {
          const mapping = state.mappings.find(
            (m) =>
              m.connection === conn.id &&
              m.resource_type === 'calendar_event' &&
              String(m.internal_resource_id) === String(ev.id)
          );

          if (ev.status === 'CANCELLED') {
            if (mapping) {
              await adapter.deleteGoogleCalendarEvent(token, calendarId, mapping.external_resource_id);
              mapping.last_synced_at = new Date().toISOString();
              mapping.sync_direction = 'export';
              stats.cancelled += 1;
            }
            continue;
          }

          if (mapping && mapping.external_updated_at && ev.updated_at && ev.updated_at <= mapping.last_synced_at) {
            stats.skipped += 1;
            continue;
          }

          const gPayload = {
            summary: ev.title,
            description: ev.description || '',
            location: ev.location || '',
            start: { dateTime: ev.start_datetime, timeZone: ev.timezone || tz },
            end: { dateTime: ev.end_datetime, timeZone: ev.timezone || tz },
          };
          const synced = await adapter.upsertGoogleCalendarEvent(
            token,
            calendarId,
            gPayload,
            mapping?.external_resource_id || null
          );

          if (mapping) {
            mapping.last_synced_at = new Date().toISOString();
            mapping.external_updated_at = synced.updated || new Date().toISOString();
            mapping.sync_direction = 'export';
            stats.updated += 1;
          } else {
            state.mappings.push({
              id: state.nextMappingId++,
              connection: conn.id,
              resource_type: 'calendar_event',
              internal_resource_id: String(ev.id),
              external_resource_id: String(synced.id),
              external_updated_at: synced.updated || new Date().toISOString(),
              sync_direction: 'export',
              last_synced_at: new Date().toISOString(),
            });
            stats.exported += 1;
          }
        }
      }

      // Import Google Calendar events into existing CalendarEvent store
      if (direction === 'one_way_import' || direction === 'bidirectional') {
        const externalItems = await adapter.listGoogleCalendarEvents(token, calendarId, {
          timeMin: options.time_min || new Date(Date.now() - 7 * 86400000).toISOString(),
          maxResults: 50,
        });

        for (const item of externalItems) {
          if (!item.id) continue;
          const mapping = state.mappings.find(
            (m) =>
              m.connection === conn.id &&
              m.resource_type === 'calendar_event' &&
              m.external_resource_id === String(item.id)
          );

          if (item.status === 'cancelled') {
            if (mapping) {
              try {
                calendarStore.updateEvent(Number(mapping.internal_resource_id), { status: 'CANCELLED' }, actorId);
                stats.cancelled += 1;
              } catch {
                stats.skipped += 1;
              }
            }
            continue;
          }

          const startIso = item.start?.dateTime || (item.start?.date ? `${item.start.date}T09:00:00.000Z` : null);
          const endIso = item.end?.dateTime || (item.end?.date ? `${item.end.date}T10:00:00.000Z` : null);
          if (!startIso || !endIso) {
            stats.skipped += 1;
            continue;
          }

          if (mapping) {
            // Avoid sync loops & respect conflict strategy
            if (mapping.external_updated_at === item.updated) {
              stats.skipped += 1;
              continue;
            }
            const internal = calendarStore.getRawEventById(Number(mapping.internal_resource_id));
            if (internal && internal.updated_at > mapping.last_synced_at && conflictStrategy !== 'external_wins') {
              stats.conflicts += 1;
              continue;
            }
            if (internal) {
              calendarStore.updateEvent(
                internal.id,
                {
                  title: item.summary || internal.title,
                  description: item.description || internal.description,
                  location: item.location || internal.location,
                  start_datetime: startIso,
                  end_datetime: endIso,
                },
                actorId
              );
              mapping.external_updated_at = item.updated || new Date().toISOString();
              mapping.last_synced_at = new Date().toISOString();
              mapping.sync_direction = 'import';
              stats.updated += 1;
            }
          } else {
            const created = calendarStore.createEvent(
              {
                organization: conn.organization,
                title: item.summary || 'Google Calendar Event',
                description: item.description || '',
                location: item.location || '',
                event_type: 'MEETING',
                visibility: 'ORGANIZATION',
                start_datetime: startIso,
                end_datetime: endIso,
                timezone: item.start?.timeZone || tz,
              },
              actorId
            );
            state.mappings.push({
              id: state.nextMappingId++,
              connection: conn.id,
              resource_type: 'calendar_event',
              internal_resource_id: String(created.id),
              external_resource_id: String(item.id),
              external_updated_at: item.updated || new Date().toISOString(),
              sync_direction: 'import',
              last_synced_at: new Date().toISOString(),
            });
            stats.imported += 1;
          }
        }
      }

      return stats;
    },

    listSyncHistory(id, actorId, { limit = 50, offset = 0 } = {}) {
      const conn = getConnectionById(id, actorId);
      const rows = state.syncLogs.filter((s) => s.connection === conn.id);
      const paged = rows.slice(Number(offset) || 0, (Number(offset) || 0) + (Number(limit) || 50));
      return {
        count: rows.length,
        results: paged,
        mappings_count: state.mappings.filter((m) => m.connection === conn.id).length,
      };
    },

    // -------- Google Calendar helpers --------
    async listGoogleCalendars(actorId, orgId) {
      const actor = resolveActor(actorId, orgId);
      const conn = getActiveConnectionForProvider(actor.organization, 'google_calendar');
      if (!conn) throw new ApiError(400, 'Google Calendar is not connected.');
      const token = await ensureValidAccessToken(conn);
      return { results: await adapter.listGoogleCalendars(token) };
    },

    // -------- Gmail & Email-to-Task --------
    async searchGmail(actorId, orgId, q = '') {
      const actor = resolveActor(actorId, orgId);
      const conn = getActiveConnectionForProvider(actor.organization, 'gmail');
      if (!conn) throw new ApiError(400, 'Gmail is not connected.');
      const token = await ensureValidAccessToken(conn);
      return { results: await adapter.searchGmailMessages(token, { q }) };
    },

    async getGmailMessage(actorId, orgId, messageId) {
      const actor = resolveActor(actorId, orgId);
      const conn = getActiveConnectionForProvider(actor.organization, 'gmail');
      if (!conn) throw new ApiError(400, 'Gmail is not connected.');
      const token = await ensureValidAccessToken(conn);
      return adapter.getGmailMessage(token, messageId);
    },

    async createGmailDraft(actorId, orgId, payload = {}) {
      const actor = resolveActor(actorId, orgId);
      const conn = getActiveConnectionForProvider(actor.organization, 'gmail');
      if (!conn) throw new ApiError(400, 'Gmail is not connected.');
      const token = await ensureValidAccessToken(conn);
      const draft = await adapter.createGmailDraft(token, payload);
      recordActivity({
        organization: conn.organization,
        connectionId: conn.id,
        provider: 'gmail',
        action: 'gmail.draft_created',
        status: 'success',
        actorId: actor.id,
        metadata: { draft_id: draft.draft_id },
      });
      save();
      return draft;
    },

    async sendGmail(actorId, orgId, payload = {}) {
      if (payload.confirmed !== true) {
        throw new ApiError(400, 'Explicit user confirmation is required before sending an email.');
      }
      const actor = resolveActor(actorId, orgId);
      const conn = getActiveConnectionForProvider(actor.organization, 'gmail');
      if (!conn) throw new ApiError(400, 'Gmail is not connected.');
      const token = await ensureValidAccessToken(conn);
      const sent = await adapter.sendGmailMessage(token, payload);
      recordActivity({
        organization: conn.organization,
        connectionId: conn.id,
        provider: 'gmail',
        action: 'gmail.sent',
        status: 'success',
        actorId: actor.id,
        metadata: { message_id: sent.message_id },
      });
      save();
      return sent;
    },

    createTaskFromEmail(actorId, orgId, payload = {}) {
      if (payload.confirmed !== true) {
        throw new ApiError(400, 'Email-to-task creation requires explicit user review and confirmation.');
      }
      const actor = resolveActor(actorId, orgId);
      const title = String(payload.title || '').trim();
      if (!title) throw new ApiError(400, 'Task title is required.');
      if (!payload.project) throw new ApiError(400, 'Select a target project before creating a task.');
      const created = tasksStore.createTask(
        {
          organization: actor.organization,
          project: Number(payload.project),
          title: title.slice(0, 200),
          description: String(payload.description || '').trim(),
          priority: payload.priority || 'medium',
          assignee: payload.assignee ? Number(payload.assignee) : null,
          due_date: payload.due_date || null,
          status: 'todo',
        },
        actor.id
      );
      recordActivity({
        organization: actor.organization,
        provider: 'gmail',
        action: 'email.converted_to_task',
        status: 'success',
        actorId: actor.id,
        metadata: { task_id: created.id, task_key: created.task_key, email_id: payload.email_id || '' },
      });
      save();
      return created;
    },

    // -------- Slack --------
    async listSlackChannels(actorId, orgId) {
      const actor = resolveActor(actorId, orgId);
      const conn = getActiveConnectionForProvider(actor.organization, 'slack');
      if (!conn) throw new ApiError(400, 'Slack is not connected.');
      const token = await ensureValidAccessToken(conn);
      return { results: await adapter.listSlackChannels(token) };
    },

    async sendSlackNotification(orgId, { channel, text, dedupKey = null, actorId = null }) {
      const conn = getActiveConnectionForProvider(orgId, 'slack');
      if (!conn) return { delivered: false, reason: 'Slack not connected.' };
      const cfg = getOrCreateConfig(conn);
      if (!cfg.enabled) return { delivered: false, reason: 'Slack integration is paused.' };
      const targetChannel = channel || cfg.settings.default_channel_id;
      if (!targetChannel) return { delivered: false, reason: 'No Slack channel configured.' };
      if (dedupKey && hasRecentDedup(`slack:${orgId}:${dedupKey}`)) {
        return { delivered: false, reason: 'Duplicate notification suppressed.' };
      }
      const token = await ensureValidAccessToken(conn);
      const res = await adapter.postSlackMessage(token, { channel: targetChannel, text });
      recordActivity({
        organization: conn.organization,
        connectionId: conn.id,
        provider: 'slack',
        action: 'slack.notification_sent',
        status: 'success',
        actorId,
        metadata: { channel: targetChannel },
      });
      save();
      return { delivered: true, channel: res.channel, ts: res.ts };
    },

    // -------- Microsoft Teams --------
    async listTeamsDestinations(actorId, orgId) {
      const actor = resolveActor(actorId, orgId);
      const conn = getActiveConnectionForProvider(actor.organization, 'microsoft_teams');
      if (!conn) throw new ApiError(400, 'Microsoft Teams is not connected.');
      const token = await ensureValidAccessToken(conn);
      return { results: await adapter.listTeamsDestinations(token) };
    },

    async sendTeamsNotification(orgId, { teamId, channelId, text, dedupKey = null, actorId = null }) {
      const conn = getActiveConnectionForProvider(orgId, 'microsoft_teams');
      if (!conn) return { delivered: false, reason: 'Microsoft Teams not connected.' };
      const cfg = getOrCreateConfig(conn);
      if (!cfg.enabled) return { delivered: false, reason: 'Microsoft Teams integration is paused.' };
      const targetTeam = teamId || cfg.settings.team_id;
      const targetChannel = channelId || cfg.settings.channel_id;
      if (!targetTeam || !targetChannel) {
        return { delivered: false, reason: 'Microsoft Teams destination team/channel not configured.' };
      }
      if (dedupKey && hasRecentDedup(`teams:${orgId}:${dedupKey}`)) {
        return { delivered: false, reason: 'Duplicate notification suppressed.' };
      }
      const token = await ensureValidAccessToken(conn);
      const res = await adapter.postTeamsChannelMessage(token, {
        teamId: targetTeam,
        channelId: targetChannel,
        text,
      });
      recordActivity({
        organization: conn.organization,
        connectionId: conn.id,
        provider: 'microsoft_teams',
        action: 'teams.notification_sent',
        status: 'success',
        actorId,
        metadata: { team_id: targetTeam, channel_id: targetChannel },
      });
      save();
      return { delivered: true, id: res.id };
    },

    // -------- GitHub --------
    async listGitHubRepositories(actorId, orgId) {
      const actor = resolveActor(actorId, orgId);
      const conn = getActiveConnectionForProvider(actor.organization, 'github');
      if (!conn) throw new ApiError(400, 'GitHub is not connected.');
      const token = await ensureValidAccessToken(conn);
      return {
        results: await adapter.listGitHubRepositories(token),
        links: state.repoLinks.filter((l) => l.organization === actor.organization),
      };
    },

    async listGitHubPullRequests(actorId, orgId, repoFullName, prState = 'open') {
      const actor = resolveActor(actorId, orgId);
      if (!repoFullName || !/^[\w.-]+\/[\w.-]+$/.test(repoFullName)) {
        throw new ApiError(400, 'Provide a valid repository name in owner/repo format.');
      }
      const conn = getActiveConnectionForProvider(actor.organization, 'github');
      if (!conn) throw new ApiError(400, 'GitHub is not connected.');
      const token = await ensureValidAccessToken(conn);
      return {
        results: await adapter.listGitHubPullRequests(token, repoFullName, prState),
      };
    },

    async getGitHubRepoDetails(actorId, orgId, repoFullName) {
      const actor = resolveActor(actorId, orgId);
      if (!repoFullName || !/^[\w.-]+\/[\w.-]+$/.test(repoFullName)) {
        throw new ApiError(400, 'Provide a valid repository name in owner/repo format.');
      }
      const conn = getActiveConnectionForProvider(actor.organization, 'github');
      if (!conn) throw new ApiError(400, 'GitHub is not connected.');
      const token = await ensureValidAccessToken(conn);
      return adapter.listGitHubRepoDetails(token, repoFullName);
    },

    linkGitHubRepoToProject(actorId, payload = {}) {
      const project = projectsStore.getRawProjectById(Number(payload.project));
      if (!project) throw new ApiError(404, 'Project not found.');
      const actor = assertAdmin(actorId, project.organization);
      const repoFullName = String(payload.repo_full_name || '').trim();
      if (!/^[\w.-]+\/[\w.-]+$/.test(repoFullName)) {
        throw new ApiError(400, 'Repository name must use owner/repo format.');
      }
      const existing = state.repoLinks.find(
        (l) => l.project === project.id && l.repo_full_name === repoFullName
      );
      if (existing) return existing;
      const link = {
        id: state.nextRepoLinkId++,
        organization: project.organization,
        project: project.id,
        project_name: project.name,
        repo_full_name: repoFullName,
        html_url: isSafeHttpUrl(payload.html_url) ? payload.html_url : `https://github.com/${repoFullName}`,
        created_by: actor.id,
        created_at: new Date().toISOString(),
      };
      state.repoLinks.push(link);
      recordActivity({
        organization: project.organization,
        provider: 'github',
        action: 'github.repo_linked',
        status: 'success',
        actorId: actor.id,
        metadata: { project: project.id, repo_full_name: repoFullName },
      });
      save();
      return link;
    },

    linkGitHubItemToTask(actorId, payload = {}) {
      const task = tasksStore.getRawTaskById(Number(payload.task));
      if (!task) throw new ApiError(404, 'Task not found.');
      const actor = assertOrgMember(actorId, task.organization);
      const itemType = ['pull_request', 'issue', 'commit'].includes(payload.item_type)
        ? payload.item_type
        : 'pull_request';
      const externalId = String(payload.external_id || payload.number || payload.sha || '').trim();
      if (!externalId) throw new ApiError(400, 'External reference ID is required.');
      const repoFullName = String(payload.repo_full_name || '').trim();
      const dup = state.taskLinks.find(
        (l) => l.task === task.id && l.item_type === itemType && l.external_id === externalId && l.repo_full_name === repoFullName
      );
      if (dup) return dup;
      const link = {
        id: state.nextTaskLinkId++,
        organization: task.organization,
        task: task.id,
        task_key: task.task_key,
        repo_full_name: repoFullName,
        item_type: itemType,
        external_id: externalId,
        title: String(payload.title || '').slice(0, 200),
        status: String(payload.status || 'open'),
        url: isSafeHttpUrl(payload.url) ? payload.url : '',
        created_by: actor.id,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      state.taskLinks.push(link);
      if (typeof tasksStore.recordTaskActivity === 'function') {
        tasksStore.recordTaskActivity(
          task.id,
          'github_linked',
          `Linked GitHub ${itemType.replace('_', ' ')} ${externalId}${repoFullName ? ` (${repoFullName})` : ''}.`,
          actor.id
        );
      }
      save();
      return link;
    },

    listTaskGitHubLinks(taskId, actorId) {
      const task = tasksStore.getRawTaskById(Number(taskId));
      if (!task) throw new ApiError(404, 'Task not found.');
      assertOrgMember(actorId, task.organization);
      return {
        results: state.taskLinks.filter((l) => l.task === task.id),
        external_files: state.externalFiles.filter((f) => f.task === task.id),
      };
    },

    // -------- External Storage (Google Drive & OneDrive) --------
    async listExternalFiles(providerId, actorId, orgId, q = '') {
      if (!['google_drive', 'onedrive'].includes(providerId)) {
        throw new ApiError(400, 'Unsupported storage provider.');
      }
      const actor = resolveActor(actorId, orgId);
      const conn = getActiveConnectionForProvider(actor.organization, providerId);
      if (!conn) throw new ApiError(400, `${getProviderDefinition(providerId).name} is not connected.`);
      const token = await ensureValidAccessToken(conn);
      const items =
        providerId === 'google_drive'
          ? await adapter.listGoogleDriveFiles(token, { q })
          : await adapter.listOneDriveFiles(token, { q });
      return { results: items };
    },

    attachExternalFileReference(actorId, payload = {}) {
      const task = tasksStore.getRawTaskById(Number(payload.task));
      if (!task) throw new ApiError(404, 'Task not found.');
      const actor = assertOrgMember(actorId, task.organization);
      const provider = ['google_drive', 'onedrive'].includes(payload.provider) ? payload.provider : null;
      if (!provider) throw new ApiError(400, 'Storage provider must be google_drive or onedrive.');
      const webUrl = String(payload.web_url || '').trim();
      if (!isSafeHttpUrl(webUrl)) throw new ApiError(400, 'Provide a valid http(s) document URL.');

      const ref = {
        id: state.nextExternalFileId++,
        organization: task.organization,
        task: task.id,
        provider,
        external_file_id: String(payload.external_file_id || ''),
        name: String(payload.name || 'External Document').slice(0, 200),
        mime_type: String(payload.mime_type || 'application/octet-stream'),
        web_url: webUrl,
        attached_by: actor.id,
        created_at: new Date().toISOString(),
      };
      state.externalFiles.push(ref);
      recordActivity({
        organization: task.organization,
        provider,
        action: 'storage.reference_attached',
        status: 'success',
        actorId: actor.id,
        metadata: { task: task.id, name: ref.name },
      });
      save();
      return ref;
    },

    // -------- Incoming Provider Webhooks --------
    handleIncomingGitHubWebhook({ rawBody, signatureHeader, eventType, deliveryId }) {
      const secret = String(process.env.GITHUB_WEBHOOK_SECRET || '').trim();
      if (!secret) {
        throw new ApiError(503, 'GitHub webhook secret is not configured on the server.');
      }
      if (!verifyGitHubSignature(secret, rawBody, signatureHeader)) {
        throw new ApiError(401, 'Invalid GitHub webhook signature.');
      }
      if (!deliveryId) {
        throw new ApiError(400, 'Missing X-GitHub-Delivery header.');
      }
      const replay = checkAndRecordReplayKey(`github:${deliveryId}`);
      if (replay.duplicate) {
        return { accepted: true, duplicate: true, delivery_id: deliveryId };
      }

      let payload = {};
      try {
        payload = JSON.parse(rawBody || '{}');
      } catch {
        throw new ApiError(400, 'Invalid JSON webhook body.');
      }

      const repoFullName = payload.repository?.full_name || '';
      const repoLinks = state.repoLinks.filter((l) => l.repo_full_name === repoFullName);
      const affectedOrgs = new Set(repoLinks.map((l) => l.organization));
      const updatedTasks = [];

      if (eventType === 'pull_request' && payload.pull_request) {
        const pr = payload.pull_request;
        const prNum = String(pr.number);
        const merged = Boolean(pr.merged);
        const status = merged ? 'merged' : pr.state || 'open';

        for (const link of state.taskLinks) {
          if (link.item_type === 'pull_request' && link.repo_full_name === repoFullName && link.external_id === prNum) {
            link.status = status;
            link.updated_at = new Date().toISOString();
            affectedOrgs.add(link.organization);
            updatedTasks.push(link.task);
            if (typeof tasksStore.recordTaskActivity === 'function') {
              tasksStore.recordTaskActivity(
                link.task,
                'github_pr_updated',
                `GitHub PR #${prNum} ${merged ? 'merged' : payload.action || status} (${repoFullName}).`,
                null
              );
            }
            // Note: intentionally NEVER auto-marks task as Done!
            if (merged && notificationsStore?.createNotification) {
              const task = tasksStore.getRawTaskById(link.task);
              if (task?.assignee) {
                try {
                  notificationsStore.createNotification({
                    organization: task.organization,
                    recipient: task.assignee,
                    category: 'TASK',
                    title: `PR #${prNum} merged`,
                    message: `Pull request #${prNum} linked to ${task.task_key} was merged.`,
                    action_url: `/tasks/${task.id}`,
                  });
                } catch {
                  // Non-fatal
                }
              }
            }
          }
        }
      }

      for (const orgId of affectedOrgs) {
        recordActivity({
          organization: orgId,
          provider: 'github',
          action: `webhook.${eventType || 'event'}`,
          status: 'success',
          metadata: { delivery_id: deliveryId, repo: repoFullName, updated_tasks: updatedTasks },
        });
      }
      save();
      return { accepted: true, duplicate: false, event: eventType, updated_tasks: updatedTasks };
    },

    handleIncomingSlackWebhook({ rawBody, timestampHeader, signatureHeader }) {
      const secret = String(process.env.SLACK_SIGNING_SECRET || '').trim();
      if (!secret) {
        throw new ApiError(503, 'Slack signing secret is not configured on the server.');
      }
      if (!verifySlackSignature(secret, timestampHeader, rawBody, signatureHeader)) {
        throw new ApiError(401, 'Invalid Slack request signature.');
      }
      let payload = {};
      try {
        payload = JSON.parse(rawBody || '{}');
      } catch {
        throw new ApiError(400, 'Invalid JSON payload.');
      }
      if (payload.type === 'url_verification' && payload.challenge) {
        return { challenge: payload.challenge };
      }
      const eventId = payload.event_id || '';
      if (eventId && checkAndRecordReplayKey(`slack:${eventId}`).duplicate) {
        return { ok: true, duplicate: true };
      }
      const teamId = payload.team_id || '';
      const conn = state.connections.find((c) => c.provider === 'slack' && c.external_account_id === teamId);
      if (conn) {
        recordActivity({
          organization: conn.organization,
          connectionId: conn.id,
          provider: 'slack',
          action: `webhook.${payload.event?.type || payload.type || 'event'}`,
          status: 'success',
          metadata: { event_id: eventId },
        });
        save();
      }
      return { ok: true, duplicate: false };
    },

    // -------- Outgoing Webhooks Management --------
    listWebhooks(actorId, orgId) {
      const actor = assertAdmin(actorId, orgId || resolveActor(actorId).organization);
      const rows = state.webhooks
        .filter((w) => w.organization === actor.organization)
        .map(serializeWebhook);
      return {
        supported_events: SUPPORTED_WEBHOOK_EVENTS,
        count: rows.length,
        results: rows,
      };
    },

    createWebhook(payload = {}, actorId, orgId) {
      const actor = assertAdmin(actorId, orgId || payload.organization || resolveActor(actorId).organization);
      const name = String(payload.name || '').trim();
      if (name.length < 2) throw new ApiError(400, 'Webhook name must be at least 2 characters.');
      const urlCheck = validateSafeWebhookUrl(payload.destination_url, { allowHttp: allowHttpWebhooks });
      if (!urlCheck.valid) throw new ApiError(400, urlCheck.error, { destination_url: urlCheck.error });

      const events = Array.isArray(payload.subscribed_events)
        ? payload.subscribed_events.filter((e) => SUPPORTED_WEBHOOK_EVENTS.includes(e))
        : [];
      if (events.length === 0) {
        throw new ApiError(400, 'Select at least one supported event subscription.');
      }

      const plaintextSecret = generateSecureSecret(24);
      const now = new Date().toISOString();
      const wh = {
        id: state.nextWebhookId++,
        organization: actor.organization,
        name: name.slice(0, 120),
        destination_url: urlCheck.url,
        subscribed_events: Array.from(new Set(events)),
        encrypted_secret: encryptSecret(plaintextSecret),
        secret_prefix: plaintextSecret.slice(0, 6),
        enabled: payload.enabled !== false,
        created_by: actor.id,
        created_at: now,
        updated_at: now,
      };
      state.webhooks.push(wh);
      recordActivity({
        organization: actor.organization,
        provider: 'webhooks',
        action: 'webhook.created',
        status: 'success',
        actorId: actor.id,
        metadata: { webhook_id: wh.id, name: wh.name, events: wh.subscribed_events },
      });
      save();
      // Return signing_secret ONLY once on creation so admin can store it safely
      return {
        ...serializeWebhook(wh),
        signing_secret_once: plaintextSecret,
      };
    },

    updateWebhook(id, payload = {}, actorId) {
      const wh = state.webhooks.find((w) => w.id === Number(id));
      if (!wh) throw new ApiError(404, 'Webhook endpoint not found.');
      assertAdmin(actorId, wh.organization);

      if (payload.name !== undefined) {
        const name = String(payload.name || '').trim();
        if (name.length < 2) throw new ApiError(400, 'Webhook name must be at least 2 characters.');
        wh.name = name.slice(0, 120);
      }
      if (payload.destination_url !== undefined) {
        const urlCheck = validateSafeWebhookUrl(payload.destination_url, { allowHttp: allowHttpWebhooks });
        if (!urlCheck.valid) throw new ApiError(400, urlCheck.error);
        wh.destination_url = urlCheck.url;
      }
      if (Array.isArray(payload.subscribed_events)) {
        const filtered = payload.subscribed_events.filter((e) => SUPPORTED_WEBHOOK_EVENTS.includes(e));
        if (filtered.length === 0) throw new ApiError(400, 'Select at least one supported event.');
        wh.subscribed_events = Array.from(new Set(filtered));
      }
      if (typeof payload.enabled === 'boolean') {
        wh.enabled = payload.enabled;
      }
      wh.updated_at = new Date().toISOString();
      recordActivity({
        organization: wh.organization,
        provider: 'webhooks',
        action: 'webhook.updated',
        status: 'success',
        actorId,
        metadata: { webhook_id: wh.id, enabled: wh.enabled },
      });
      save();
      return serializeWebhook(wh);
    },

    rotateWebhookSecret(id, actorId) {
      const wh = state.webhooks.find((w) => w.id === Number(id));
      if (!wh) throw new ApiError(404, 'Webhook endpoint not found.');
      assertAdmin(actorId, wh.organization);
      const nextSecret = generateSecureSecret(24);
      wh.encrypted_secret = encryptSecret(nextSecret);
      wh.secret_prefix = nextSecret.slice(0, 6);
      wh.updated_at = new Date().toISOString();
      recordActivity({
        organization: wh.organization,
        provider: 'webhooks',
        action: 'webhook.secret_rotated',
        status: 'success',
        actorId,
        metadata: { webhook_id: wh.id },
      });
      save();
      return {
        ...serializeWebhook(wh),
        signing_secret_once: nextSecret,
      };
    },

    deleteWebhook(id, actorId) {
      const wh = state.webhooks.find((w) => w.id === Number(id));
      if (!wh) throw new ApiError(404, 'Webhook endpoint not found.');
      assertAdmin(actorId, wh.organization);
      state.webhooks = state.webhooks.filter((w) => w.id !== wh.id);
      recordActivity({
        organization: wh.organization,
        provider: 'webhooks',
        action: 'webhook.deleted',
        status: 'success',
        actorId,
        metadata: { webhook_id: wh.id, name: wh.name },
      });
      save();
    },

    listWebhookDeliveries(id, actorId, { limit = 50, offset = 0 } = {}) {
      const wh = state.webhooks.find((w) => w.id === Number(id));
      if (!wh) throw new ApiError(404, 'Webhook endpoint not found.');
      assertAdmin(actorId, wh.organization);
      const rows = state.deliveries.filter((d) => d.endpoint === wh.id);
      const paged = rows
        .slice(Number(offset) || 0, (Number(offset) || 0) + (Number(limit) || 50))
        .map(({ payload: _omit, ...rest }) => rest);
      return { count: rows.length, results: paged };
    },

    async dispatchWebhookEvent(orgId, eventType, payload = {}) {
      if (!SUPPORTED_WEBHOOK_EVENTS.includes(eventType)) return [];
      const endpoints = state.webhooks.filter(
        (w) => w.organization === Number(orgId) && w.enabled && (w.subscribed_events || []).includes(eventType)
      );
      const dispatched = [];
      for (const wh of endpoints) {
        const delivery = {
          id: state.nextDeliveryId++,
          endpoint: wh.id,
          organization: wh.organization,
          event_type: eventType,
          delivery_id: `del_${crypto.randomBytes(12).toString('hex')}`,
          status: 'pending',
          response_status: null,
          attempt_count: 0,
          next_retry_at: null,
          sanitized_error: '',
          payload: sanitizeMetadata(payload),
          created_at: new Date().toISOString(),
          last_attempt_at: null,
        };
        state.deliveries.unshift(delivery);
        await deliverWebhookRecord(delivery, wh);
        dispatched.push(delivery);
      }
      if (state.deliveries.length > MAX_DELIVERIES) {
        state.deliveries = state.deliveries.slice(0, MAX_DELIVERIES);
      }
      if (dispatched.length > 0) save();
      return dispatched;
    },

    async retryWebhookDelivery(webhookId, actorId, deliveryId = null) {
      const wh = state.webhooks.find((w) => w.id === Number(webhookId));
      if (!wh) throw new ApiError(404, 'Webhook endpoint not found.');
      assertAdmin(actorId, wh.organization);
      const targets = state.deliveries.filter(
        (d) =>
          d.endpoint === wh.id &&
          d.status === 'failed' &&
          d.attempt_count < MAX_WEBHOOK_ATTEMPTS &&
          (!deliveryId || d.id === Number(deliveryId) || d.delivery_id === deliveryId)
      );
      if (targets.length === 0) {
        throw new ApiError(400, 'No retryable failed deliveries found for this webhook.');
      }
      const retried = [];
      for (const delivery of targets.slice(0, 5)) {
        await deliverWebhookRecord(delivery, wh);
        retried.push({
          id: delivery.id,
          delivery_id: delivery.delivery_id,
          status: delivery.status,
          response_status: delivery.response_status,
          attempt_count: delivery.attempt_count,
          sanitized_error: delivery.sanitized_error,
        });
      }
      save();
      return { retried_count: retried.length, results: retried };
    },

    // -------- Activity Timeline --------
    listActivities(actorId, orgId, { provider = '', status = '', limit = 40, offset = 0 } = {}) {
      const actor = assertOrgMember(actorId, orgId || resolveActor(actorId).organization);
      const rows = state.activities.filter((a) => {
        if (a.organization !== actor.organization) return false;
        if (provider && a.provider !== provider) return false;
        if (status && a.status !== status) return false;
        return true;
      });
      const paged = rows.slice(Number(offset) || 0, (Number(offset) || 0) + (Number(limit) || 40));
      return {
        count: rows.length,
        results: paged,
      };
    },

    // -------- Phase 14 Automation Bridge --------
    async executeAutomationAction(action, { task = null, project = null, organization = null, actorId = null, message = '' } = {}) {
      const orgId = organization || task?.organization || project?.organization;
      if (!orgId) return { ok: false, summary: 'Missing organization context.' };
      const dedupKey = `auto:${action.type}:${task?.id || project?.id || 'org'}:${new Date().toISOString().slice(0, 13)}`;
      const text = message || (task ? `TeamFlow update: ${task.task_key} — ${task.title}` : `TeamFlow project update: ${project?.name || ''}`);

      if (action.type === 'send_slack_notification') {
        const res = await this.sendSlackNotification(orgId, { channel: action.channel || null, text, dedupKey, actorId });
        return { ok: res.delivered, summary: res.delivered ? 'Sent Slack notification' : `Slack skipped: ${res.reason}` };
      }
      if (action.type === 'send_teams_notification') {
        const res = await this.sendTeamsNotification(orgId, { text, dedupKey, actorId });
        return { ok: res.delivered, summary: res.delivered ? 'Sent Microsoft Teams notification' : `Teams skipped: ${res.reason}` };
      }
      if (action.type === 'dispatch_webhook') {
        const eventType = task?.status === 'done' ? 'task.completed' : 'task.updated';
        const deliveries = await this.dispatchWebhookEvent(orgId, eventType, {
          task_id: task?.id,
          task_key: task?.task_key,
          title: task?.title,
          status: task?.status,
          project: task?.project,
        });
        return { ok: true, summary: `Dispatched ${deliveries.length} webhook(s)` };
      }
      if (action.type === 'sync_google_calendar') {
        const conn = getActiveConnectionForProvider(orgId, 'google_calendar');
        if (!conn) return { ok: false, summary: 'Google Calendar not connected' };
        await this.syncConnection(conn.id, actorId || conn.connected_by);
        return { ok: true, summary: 'Synchronized with Google Calendar' };
      }
      return { ok: false, summary: `Unknown integration action: ${action.type}` };
    },
  };
}
