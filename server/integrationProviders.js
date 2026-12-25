import { getRedirectUri, isSafeHttpUrl } from './integrationSecurity.js';

export const INTEGRATION_CATEGORIES = [
  { id: 'calendar', label: 'Calendar Integrations', description: 'Synchronize meetings and schedules with external calendars.' },
  { id: 'email', label: 'Email Integrations', description: 'Search authorized messages, draft replies, and turn emails into tasks.' },
  { id: 'communication', label: 'Communication Integrations', description: 'Deliver TeamFlow alerts, reminders, and updates to team channels.' },
  { id: 'developer', label: 'Developer Integrations', description: 'Link repositories, pull requests, commits, and issues to projects and tasks.' },
  { id: 'storage', label: 'Storage Integrations', description: 'Browse permitted external files and link references to TeamFlow tasks.' },
  { id: 'automation', label: 'Automation Integrations', description: 'Extend Phase 14 automation rules with external service actions.' },
  { id: 'webhooks', label: 'Webhooks', description: 'Send signed event payloads to external HTTPS endpoints and verify incoming hooks.' },
];

export const PROVIDER_CATALOG = {
  google_calendar: {
    id: 'google_calendar',
    name: 'Google Calendar',
    category: 'calendar',
    description: 'Import Google Calendar events and export TeamFlow meetings using your existing calendar database.',
    auth_type: 'oauth2',
    docs_url: 'https://console.cloud.google.com/apis/credentials',
    env_vars: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
    optional_env_vars: ['GOOGLE_REDIRECT_URI'],
    authorize_url: 'https://accounts.google.com/o/oauth2/v2/auth',
    token_url: 'https://oauth2.googleapis.com/token',
    revoke_url: 'https://oauth2.googleapis.com/revoke',
    scopes: [
      'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
      'https://www.googleapis.com/auth/calendar.events',
    ],
    use_pkce: true,
    extra_auth_params: { access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true' },
    capabilities: [
      'View connected calendars',
      'Import Google Calendar events into TeamFlow',
      'Export TeamFlow meetings to a selected calendar',
      'Sync meeting updates and cancellations',
      'Track sync direction and prevent duplicates',
    ],
    limitations: [
      'Defaults to safe one-way export/import per selected calendar until a conflict strategy is chosen.',
      'Requires GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to be configured on the server.',
    ],
    default_settings: {
      calendar_id: 'primary',
      sync_direction: 'one_way_export',
      conflict_strategy: 'teamflow_wins',
      auto_sync_meetings: false,
      timezone: 'UTC',
    },
  },
  gmail: {
    id: 'gmail',
    name: 'Gmail',
    category: 'email',
    description: 'Search authorized messages, compose drafts, send approved emails, and convert emails into tasks with confirmation.',
    auth_type: 'oauth2',
    docs_url: 'https://console.cloud.google.com/apis/credentials',
    env_vars: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
    optional_env_vars: ['GOOGLE_REDIRECT_URI'],
    authorize_url: 'https://accounts.google.com/o/oauth2/v2/auth',
    token_url: 'https://oauth2.googleapis.com/token',
    revoke_url: 'https://oauth2.googleapis.com/revoke',
    scopes: [
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/gmail.compose',
      'https://www.googleapis.com/auth/gmail.send',
    ],
    use_pkce: true,
    extra_auth_params: { access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true' },
    capabilities: [
      'Search authorized Gmail messages',
      'Read selected message details',
      'Create email drafts',
      'Send email after explicit confirmation',
      'Convert selected emails into reviewed TeamFlow tasks',
    ],
    limitations: [
      'Never creates tasks automatically from incoming email without explicit user review and confirmation.',
      'Tokens remain strictly encrypted on the server and are never exposed to browser JavaScript.',
    ],
    default_settings: {
      default_sender_label: '',
      require_send_confirmation: true,
      max_search_results: 20,
    },
  },
  slack: {
    id: 'slack',
    name: 'Slack',
    category: 'communication',
    description: 'Deliver task assignments, project updates, meeting reminders, and critical alerts to permitted Slack channels.',
    auth_type: 'oauth2',
    docs_url: 'https://api.slack.com/apps',
    env_vars: ['SLACK_CLIENT_ID', 'SLACK_CLIENT_SECRET'],
    optional_env_vars: ['SLACK_REDIRECT_URI', 'SLACK_SIGNING_SECRET'],
    authorize_url: 'https://slack.com/oauth/v2/authorize',
    token_url: 'https://slack.com/api/oauth.v2.access',
    revoke_url: 'https://slack.com/api/auth.revoke',
    scopes: ['channels:read', 'chat:write', 'groups:read'],
    use_pkce: false,
    extra_auth_params: {},
    capabilities: [
      'Connect Slack workspace via OAuth',
      'List permitted public and invited channels',
      'Post task, project, and meeting notifications',
      'Receive signature-verified Slack event webhooks',
      'Prevent duplicate channel alerts',
    ],
    limitations: [
      'Only posts to channels where the Slack app has been granted membership and chat:write permission.',
      'Incoming Slack events require SLACK_SIGNING_SECRET to verify request signatures.',
    ],
    default_settings: {
      default_channel_id: '',
      default_channel_name: '',
      notify_task_events: true,
      notify_project_updates: true,
      notify_meeting_reminders: true,
      notify_critical_alerts: true,
      notify_overdue_tasks: true,
    },
  },
  microsoft_teams: {
    id: 'microsoft_teams',
    name: 'Microsoft Teams',
    category: 'communication',
    description: 'Send TeamFlow notifications, project updates, meeting reminders, and alert cards through Microsoft Graph.',
    auth_type: 'oauth2',
    docs_url: 'https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade',
    env_vars: ['MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET'],
    optional_env_vars: ['MICROSOFT_REDIRECT_URI', 'MICROSOFT_TENANT_ID'],
    authorize_url: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    token_url: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    revoke_url: '',
    scopes: ['offline_access', 'User.Read', 'Team.ReadBasic.All', 'Channel.ReadBasic.All', 'ChannelMessage.Send'],
    use_pkce: true,
    extra_auth_params: { response_mode: 'query' },
    capabilities: [
      'Connect Microsoft account via OAuth',
      'Read basic joined teams and channels when permitted',
      'Send task, project, and meeting alert messages to configured channels',
    ],
    limitations: [
      'ChannelMessage.Send requires tenant admin approval in many Microsoft 365 organizations.',
      'Reading private chats, call recordings, and tenant-wide messages is intentionally unsupported.',
      'Microsoft Graph does not expose a standard token revocation endpoint; disconnect deletes stored tokens.',
    ],
    default_settings: {
      team_id: '',
      team_name: '',
      channel_id: '',
      channel_name: '',
      notify_task_events: true,
      notify_project_updates: true,
      notify_meeting_reminders: true,
      notify_critical_alerts: true,
    },
  },
  github: {
    id: 'github',
    name: 'GitHub',
    category: 'developer',
    description: 'Link repositories to projects, surface pull requests, commits, and issues on tasks, and process signed webhooks.',
    auth_type: 'oauth2',
    docs_url: 'https://github.com/settings/developers',
    env_vars: ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET'],
    optional_env_vars: ['GITHUB_REDIRECT_URI', 'GITHUB_WEBHOOK_SECRET'],
    authorize_url: 'https://github.com/login/oauth/authorize',
    token_url: 'https://github.com/login/oauth/access_token',
    revoke_url: '',
    scopes: ['read:user', 'repo'],
    use_pkce: false,
    extra_auth_params: {},
    capabilities: [
      'Browse permitted repositories, branches, pull requests, commits, and issues',
      'Link GitHub repositories to TeamFlow projects',
      'Link pull requests, commits, and issues to TeamFlow tasks',
      'Process signature-verified GitHub webhooks with replay protection',
    ],
    limitations: [
      'Merging a pull request updates linked task activity and notifies members; it never marks a task Done automatically unless explicitly configured in an automation rule.',
      'Incoming webhooks require GITHUB_WEBHOOK_SECRET for X-Hub-Signature-256 verification.',
    ],
    default_settings: {
      auto_update_linked_tasks: true,
      notify_on_pr_merge: true,
      default_owner: '',
    },
  },
  google_drive: {
    id: 'google_drive',
    name: 'Google Drive',
    category: 'storage',
    description: 'Browse permitted Google Drive files and attach external document references to TeamFlow tasks without duplicating storage.',
    auth_type: 'oauth2',
    docs_url: 'https://console.cloud.google.com/apis/credentials',
    env_vars: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'],
    optional_env_vars: ['GOOGLE_REDIRECT_URI'],
    authorize_url: 'https://accounts.google.com/o/oauth2/v2/auth',
    token_url: 'https://oauth2.googleapis.com/token',
    revoke_url: 'https://oauth2.googleapis.com/revoke',
    scopes: ['https://www.googleapis.com/auth/drive.metadata.readonly', 'https://www.googleapis.com/auth/drive.file'],
    use_pkce: true,
    extra_auth_params: { access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true' },
    capabilities: [
      'Browse permitted Drive file metadata',
      'Link external Drive references to TeamFlow tasks',
      'Share permitted document links with authorized members',
    ],
    limitations: [
      'Uses least-privilege drive.metadata.readonly and drive.file scopes; never downloads or copies files without explicit user action.',
      'External references are stored separately from internally uploaded Phase 15 documents.',
    ],
    default_settings: {
      folder_id: '',
      folder_name: '',
      allow_reference_linking: true,
    },
  },
  onedrive: {
    id: 'onedrive',
    name: 'OneDrive',
    category: 'storage',
    description: 'Browse permitted Microsoft OneDrive files and attach external document references separately from internal uploads.',
    auth_type: 'oauth2',
    docs_url: 'https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade',
    env_vars: ['MICROSOFT_CLIENT_ID', 'MICROSOFT_CLIENT_SECRET'],
    optional_env_vars: ['MICROSOFT_REDIRECT_URI', 'MICROSOFT_TENANT_ID'],
    authorize_url: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    token_url: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    revoke_url: '',
    scopes: ['offline_access', 'User.Read', 'Files.Read'],
    use_pkce: true,
    extra_auth_params: { response_mode: 'query' },
    capabilities: [
      'Browse permitted OneDrive files and folders',
      'Attach external file references to tasks',
      'Share authorized OneDrive web links',
    ],
    limitations: [
      'Requires MICROSOFT_CLIENT_ID and MICROSOFT_CLIENT_SECRET configured in server secrets.',
      'Never copies or downloads OneDrive contents without explicit user authorization.',
    ],
    default_settings: {
      folder_id: '',
      folder_name: '',
      allow_reference_linking: true,
    },
  },
};

export const PROVIDER_IDS = Object.keys(PROVIDER_CATALOG);

export function getProviderDefinition(providerId) {
  return PROVIDER_CATALOG[String(providerId || '').trim()] || null;
}

export function getProviderRedirectUri(providerId) {
  const def = getProviderDefinition(providerId);
  if (!def) return getRedirectUri('/auth/callback');
  if (def.env_vars.includes('GOOGLE_CLIENT_ID') && process.env.GOOGLE_REDIRECT_URI) {
    return String(process.env.GOOGLE_REDIRECT_URI).trim();
  }
  if (providerId === 'github' && process.env.GITHUB_REDIRECT_URI) {
    return String(process.env.GITHUB_REDIRECT_URI).trim();
  }
  if (providerId === 'slack' && process.env.SLACK_REDIRECT_URI) {
    return String(process.env.SLACK_REDIRECT_URI).trim();
  }
  if (def.env_vars.includes('MICROSOFT_CLIENT_ID') && process.env.MICROSOFT_REDIRECT_URI) {
    return String(process.env.MICROSOFT_REDIRECT_URI).trim();
  }
  return getRedirectUri('/auth/callback');
}

export function getProviderCredentials(providerId) {
  const def = getProviderDefinition(providerId);
  if (!def) return { clientId: '', clientSecret: '', configured: false, missingEnv: [] };
  const clientIdVar = def.env_vars[0];
  const clientSecretVar = def.env_vars[1];
  const clientId = String(process.env[clientIdVar] || '').trim();
  const clientSecret = String(process.env[clientSecretVar] || '').trim();
  const missingEnv = [];
  if (!clientId) missingEnv.push(clientIdVar);
  if (!clientSecret) missingEnv.push(clientSecretVar);
  return {
    clientId,
    clientSecret,
    configured: missingEnv.length === 0,
    missingEnv,
    redirectUri: getProviderRedirectUri(providerId),
    webhookSecretConfigured:
      providerId === 'github'
        ? Boolean(String(process.env.GITHUB_WEBHOOK_SECRET || '').trim())
        : providerId === 'slack'
          ? Boolean(String(process.env.SLACK_SIGNING_SECRET || '').trim())
          : true,
  };
}

export function resolveMicrosoftAuthority(pathSuffix) {
  const tenant = String(process.env.MICROSOFT_TENANT_ID || 'common').trim() || 'common';
  return `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/${pathSuffix}`;
}

export function buildAuthorizationUrl(providerId, { state, pkce = null, redirectUri = null } = {}) {
  const def = getProviderDefinition(providerId);
  if (!def) throw new Error(`Unknown provider: ${providerId}`);
  const creds = getProviderCredentials(providerId);
  if (!creds.configured) {
    throw new Error(`Missing required environment variables: ${creds.missingEnv.join(', ')}`);
  }
  const finalRedirect = redirectUri || creds.redirectUri;
  const authBase =
    def.env_vars.includes('MICROSOFT_CLIENT_ID')
      ? resolveMicrosoftAuthority('authorize')
      : def.authorize_url;

  const params = new URLSearchParams({
    client_id: creds.clientId,
    redirect_uri: finalRedirect,
    response_type: 'code',
    scope: def.scopes.join(providerId === 'slack' ? ',' : ' '),
    state,
    ...(def.extra_auth_params || {}),
  });

  if (def.use_pkce && pkce?.challenge) {
    params.set('code_challenge', pkce.challenge);
    params.set('code_challenge_method', pkce.method || 'S256');
  }

  return `${authBase}?${params.toString()}`;
}

async function parseJsonResponse(resp) {
  const text = await resp.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text.slice(0, 300) };
  }
}

export function createProviderAdapter({ fetchImpl = globalThis.fetch } = {}) {
  async function requestJson(url, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs || 15000);
    try {
      const resp = await fetchImpl(url, { ...options, signal: controller.signal });
      const data = await parseJsonResponse(resp);
      return { ok: resp.ok, status: resp.status, data };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async exchangeAuthorizationCode(providerId, { code, redirectUri, codeVerifier = null }) {
      const def = getProviderDefinition(providerId);
      const creds = getProviderCredentials(providerId);
      if (!def || !creds.configured) {
        throw new Error(`Provider '${providerId}' is not configured on the server.`);
      }
      const tokenUrl = def.env_vars.includes('MICROSOFT_CLIENT_ID')
        ? resolveMicrosoftAuthority('token')
        : def.token_url;

      const body = new URLSearchParams({
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        code,
        redirect_uri: redirectUri || creds.redirectUri,
      });
      if (providerId !== 'github') {
        body.set('grant_type', 'authorization_code');
      }
      if (codeVerifier) {
        body.set('code_verifier', codeVerifier);
      }

      const { ok, status, data } = await requestJson(tokenUrl, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
      });

      if (!ok || data?.error || (providerId === 'slack' && data?.ok === false)) {
        const msg = data?.error_description || data?.error || `Token exchange failed (HTTP ${status}).`;
        throw new Error(msg);
      }

      const accessToken = data.access_token || data.authed_user?.access_token;
      if (!accessToken) {
        throw new Error('Provider did not return an access token.');
      }

      const grantedScopes = (() => {
        if (typeof data.scope === 'string') {
          return data.scope.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean);
        }
        if (Array.isArray(data.scope)) return data.scope;
        return def.scopes;
      })();

      return {
        access_token: accessToken,
        refresh_token: data.refresh_token || '',
        expires_in: Number(data.expires_in) || null,
        granted_scopes: grantedScopes,
        raw_account_hint:
          providerId === 'slack'
            ? { id: data.team?.id || '', name: data.team?.name || '' }
            : null,
      };
    },

    async refreshAccessToken(providerId, refreshToken) {
      const def = getProviderDefinition(providerId);
      const creds = getProviderCredentials(providerId);
      if (!def || !creds.configured) {
        throw new Error(`Provider '${providerId}' is not configured.`);
      }
      if (!refreshToken) {
        throw new Error('No refresh token available. Please reconnect the integration.');
      }
      const tokenUrl = def.env_vars.includes('MICROSOFT_CLIENT_ID')
        ? resolveMicrosoftAuthority('token')
        : def.token_url;

      const body = new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        refresh_token: refreshToken,
      });

      const { ok, status, data } = await requestJson(tokenUrl, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
      });

      if (!ok || !data?.access_token) {
        throw new Error(data?.error_description || data?.error || `Token refresh failed (HTTP ${status}).`);
      }

      return {
        access_token: data.access_token,
        refresh_token: data.refresh_token || refreshToken,
        expires_in: Number(data.expires_in) || null,
      };
    },

    async revokeToken(providerId, accessToken) {
      const def = getProviderDefinition(providerId);
      if (!def || !def.revoke_url || !accessToken) return { revoked: false, reason: 'Provider does not expose token revocation.' };
      try {
        if (def.env_vars.includes('GOOGLE_CLIENT_ID')) {
          const resp = await requestJson(`${def.revoke_url}?token=${encodeURIComponent(accessToken)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          });
          return { revoked: resp.ok };
        }
        if (providerId === 'slack') {
          const resp = await requestJson(def.revoke_url, {
            method: 'POST',
            headers: { Authorization: `Bearer ${accessToken}` },
          });
          return { revoked: Boolean(resp.ok && resp.data?.ok !== false) };
        }
        return { revoked: false };
      } catch (err) {
        return { revoked: false, reason: err.message };
      }
    },

    async fetchAccountProfile(providerId, accessToken) {
      if (!accessToken) throw new Error('Access token required.');
      if (providerId === 'google_calendar' || providerId === 'gmail' || providerId === 'google_drive') {
        const res = await requestJson('https://www.googleapis.com/oauth2/v2/userinfo', {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!res.ok) throw new Error(`Google profile verification failed (HTTP ${res.status}).`);
        return {
          account_id: String(res.data.id || res.data.email || ''),
          account_name: String(res.data.email || res.data.name || 'Google Account'),
        };
      }
      if (providerId === 'github') {
        const res = await requestJson('https://api.github.com/user', {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/vnd.github+json',
            'User-Agent': 'TeamFlow-Integrations',
          },
        });
        if (!res.ok) throw new Error(`GitHub verification failed (HTTP ${res.status}).`);
        return {
          account_id: String(res.data.id || res.data.login || ''),
          account_name: String(res.data.login || res.data.name || 'GitHub Account'),
        };
      }
      if (providerId === 'slack') {
        const res = await requestJson('https://slack.com/api/auth.test', {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!res.ok || res.data?.ok === false) {
          throw new Error(res.data?.error || `Slack verification failed (HTTP ${res.status}).`);
        }
        return {
          account_id: String(res.data.team_id || ''),
          account_name: String(res.data.team || res.data.user || 'Slack Workspace'),
        };
      }
      if (providerId === 'microsoft_teams' || providerId === 'onedrive') {
        const res = await requestJson('https://graph.microsoft.com/v1.0/me', {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!res.ok) throw new Error(`Microsoft verification failed (HTTP ${res.status}).`);
        return {
          account_id: String(res.data.id || ''),
          account_name: String(res.data.userPrincipalName || res.data.mail || res.data.displayName || 'Microsoft Account'),
        };
      }
      throw new Error(`Unsupported provider: ${providerId}`);
    },

    // -------- Google Calendar --------
    async listGoogleCalendars(accessToken) {
      const res = await requestJson('https://www.googleapis.com/calendar/v3/users/me/calendarList', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) throw new Error(res.data?.error?.message || `Calendar list failed (HTTP ${res.status}).`);
      return (res.data.items || []).map((cal) => ({
        id: cal.id,
        summary: cal.summary,
        primary: Boolean(cal.primary),
        timeZone: cal.timeZone || 'UTC',
        accessRole: cal.accessRole || 'reader',
      }));
    },

    async listGoogleCalendarEvents(accessToken, calendarId = 'primary', { timeMin, timeMax, maxResults = 50 } = {}) {
      const params = new URLSearchParams({
        singleEvents: 'true',
        orderBy: 'startTime',
        maxResults: String(Math.min(100, Math.max(1, maxResults))),
      });
      if (timeMin) params.set('timeMin', timeMin);
      if (timeMax) params.set('timeMax', timeMax);
      const res = await requestJson(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!res.ok) throw new Error(res.data?.error?.message || `Calendar events fetch failed (HTTP ${res.status}).`);
      return res.data.items || [];
    },

    async upsertGoogleCalendarEvent(accessToken, calendarId, eventPayload, externalEventId = null) {
      const method = externalEventId ? 'PATCH' : 'POST';
      const url = externalEventId
        ? `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(externalEventId)}`
        : `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;
      const res = await requestJson(url, {
        method,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(eventPayload),
      });
      if (!res.ok) throw new Error(res.data?.error?.message || `Calendar event sync failed (HTTP ${res.status}).`);
      return res.data;
    },

    async deleteGoogleCalendarEvent(accessToken, calendarId, externalEventId) {
      const res = await requestJson(
        `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(externalEventId)}`,
        { method: 'DELETE', headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!res.ok && res.status !== 404 && res.status !== 410) {
        throw new Error(res.data?.error?.message || `Calendar delete failed (HTTP ${res.status}).`);
      }
      return { deleted: true };
    },

    // -------- Gmail --------
    async searchGmailMessages(accessToken, { q = '', maxResults = 20 } = {}) {
      const params = new URLSearchParams({ maxResults: String(Math.min(50, Math.max(1, maxResults))) });
      if (q) params.set('q', String(q));
      const listRes = await requestJson(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!listRes.ok) throw new Error(listRes.data?.error?.message || `Gmail search failed (HTTP ${listRes.status}).`);
      const ids = (listRes.data.messages || []).slice(0, maxResults);
      const messages = [];
      for (const item of ids) {
        const msgRes = await requestJson(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(item.id)}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Date`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        if (!msgRes.ok) continue;
        const headers = msgRes.data.payload?.headers || [];
        const getH = (name) => headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value || '';
        messages.push({
          id: msgRes.data.id,
          thread_id: msgRes.data.threadId,
          subject: getH('Subject') || '(No subject)',
          from: getH('From'),
          to: getH('To'),
          date: getH('Date'),
          snippet: msgRes.data.snippet || '',
        });
      }
      return messages;
    },

    async getGmailMessage(accessToken, messageId) {
      const res = await requestJson(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}?format=full`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!res.ok) throw new Error(res.data?.error?.message || `Gmail message fetch failed (HTTP ${res.status}).`);
      const headers = res.data.payload?.headers || [];
      const getH = (name) => headers.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value || '';
      const extractText = (part) => {
        if (!part) return '';
        if (part.mimeType === 'text/plain' && part.body?.data) {
          return Buffer.from(part.body.data.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
        }
        if (Array.isArray(part.parts)) {
          for (const sub of part.parts) {
            const text = extractText(sub);
            if (text) return text;
          }
        }
        return '';
      };
      return {
        id: res.data.id,
        thread_id: res.data.threadId,
        subject: getH('Subject') || '(No subject)',
        from: getH('From'),
        to: getH('To'),
        date: getH('Date'),
        snippet: res.data.snippet || '',
        body: extractText(res.data.payload) || res.data.snippet || '',
      };
    },

    async createGmailDraft(accessToken, { to, subject, body }) {
      const raw = buildRfc2822Message({ to, subject, body });
      const res = await requestJson('https://gmail.googleapis.com/gmail/v1/users/me/drafts', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ message: { raw } }),
      });
      if (!res.ok) throw new Error(res.data?.error?.message || `Gmail draft failed (HTTP ${res.status}).`);
      return { draft_id: res.data.id, message_id: res.data.message?.id || null };
    },

    async sendGmailMessage(accessToken, { to, subject, body }) {
      const raw = buildRfc2822Message({ to, subject, body });
      const res = await requestJson('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw }),
      });
      if (!res.ok) throw new Error(res.data?.error?.message || `Gmail send failed (HTTP ${res.status}).`);
      return { message_id: res.data.id, thread_id: res.data.threadId || null };
    },

    // -------- Slack --------
    async listSlackChannels(accessToken) {
      const res = await requestJson(
        'https://slack.com/api/conversations.list?types=public_channel,private_channel&exclude_archived=true&limit=100',
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!res.ok || res.data?.ok === false) {
        throw new Error(res.data?.error || `Slack channels request failed (HTTP ${res.status}).`);
      }
      return (res.data.channels || []).map((ch) => ({
        id: ch.id,
        name: ch.name,
        is_private: Boolean(ch.is_private),
        is_member: Boolean(ch.is_member),
        num_members: ch.num_members ?? 0,
      }));
    },

    async postSlackMessage(accessToken, { channel, text, blocks = null }) {
      const payload = { channel, text };
      if (Array.isArray(blocks) && blocks.length > 0) payload.blocks = blocks;
      const res = await requestJson('https://slack.com/api/chat.postMessage', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json; charset=utf-8',
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok || res.data?.ok === false) {
        throw new Error(res.data?.error || `Slack message delivery failed (HTTP ${res.status}).`);
      }
      return { ts: res.data.ts, channel: res.data.channel };
    },

    // -------- Microsoft Teams --------
    async listTeamsDestinations(accessToken) {
      const teamsRes = await requestJson('https://graph.microsoft.com/v1.0/me/joinedTeams', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!teamsRes.ok) {
        throw new Error(
          teamsRes.data?.error?.message ||
            `Microsoft Teams access denied or unavailable (HTTP ${teamsRes.status}).`
        );
      }
      const teams = [];
      for (const team of (teamsRes.data.value || []).slice(0, 20)) {
        const chRes = await requestJson(
          `https://graph.microsoft.com/v1.0/teams/${encodeURIComponent(team.id)}/channels`,
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        teams.push({
          id: team.id,
          name: team.displayName,
          channels: chRes.ok
            ? (chRes.data.value || []).map((c) => ({ id: c.id, name: c.displayName }))
            : [],
        });
      }
      return teams;
    },

    async postTeamsChannelMessage(accessToken, { teamId, channelId, text }) {
      const res = await requestJson(
        `https://graph.microsoft.com/v1.0/teams/${encodeURIComponent(teamId)}/channels/${encodeURIComponent(channelId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            body: { contentType: 'text', content: String(text) },
          }),
        }
      );
      if (!res.ok) {
        throw new Error(res.data?.error?.message || `Teams delivery failed (HTTP ${res.status}).`);
      }
      return { id: res.data.id };
    },

    // -------- GitHub --------
    async listGitHubRepositories(accessToken) {
      const res = await requestJson('https://api.github.com/user/repos?sort=updated&per_page=50', {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'TeamFlow-Integrations',
        },
      });
      if (!res.ok) throw new Error(res.data?.message || `GitHub repositories failed (HTTP ${res.status}).`);
      return (Array.isArray(res.data) ? res.data : []).map((r) => ({
        id: String(r.id),
        full_name: r.full_name,
        name: r.name,
        owner: r.owner?.login || '',
        private: Boolean(r.private),
        default_branch: r.default_branch || 'main',
        html_url: isSafeHttpUrl(r.html_url) ? r.html_url : '',
        description: r.description || '',
        open_issues_count: r.open_issues_count || 0,
        updated_at: r.updated_at || '',
      }));
    },

    async listGitHubPullRequests(accessToken, repoFullName, state = 'open') {
      const res = await requestJson(
        `https://api.github.com/repos/${repoFullName}/pulls?state=${encodeURIComponent(state)}&per_page=30`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/vnd.github+json',
            'User-Agent': 'TeamFlow-Integrations',
          },
        }
      );
      if (!res.ok) throw new Error(res.data?.message || `GitHub pull requests failed (HTTP ${res.status}).`);
      return (Array.isArray(res.data) ? res.data : []).map((pr) => ({
        id: String(pr.id),
        number: pr.number,
        title: pr.title,
        state: pr.state,
        merged: Boolean(pr.merged_at),
        author: pr.user?.login || '',
        branch: pr.head?.ref || '',
        base_branch: pr.base?.ref || '',
        html_url: isSafeHttpUrl(pr.html_url) ? pr.html_url : '',
        updated_at: pr.updated_at || '',
      }));
    },

    async listGitHubRepoDetails(accessToken, repoFullName) {
      const headers = {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'TeamFlow-Integrations',
      };
      const [branchesRes, commitsRes, issuesRes] = await Promise.all([
        requestJson(`https://api.github.com/repos/${repoFullName}/branches?per_page=20`, { headers }),
        requestJson(`https://api.github.com/repos/${repoFullName}/commits?per_page=20`, { headers }),
        requestJson(`https://api.github.com/repos/${repoFullName}/issues?state=open&per_page=20`, { headers }),
      ]);
      return {
        branches: branchesRes.ok && Array.isArray(branchesRes.data)
          ? branchesRes.data.map((b) => ({ name: b.name, sha: b.commit?.sha || '' }))
          : [],
        commits: commitsRes.ok && Array.isArray(commitsRes.data)
          ? commitsRes.data.map((c) => ({
              sha: c.sha,
              message: (c.commit?.message || '').split('\n')[0],
              author: c.author?.login || c.commit?.author?.name || '',
              date: c.commit?.author?.date || '',
              html_url: isSafeHttpUrl(c.html_url) ? c.html_url : '',
            }))
          : [],
        issues: issuesRes.ok && Array.isArray(issuesRes.data)
          ? issuesRes.data
              .filter((i) => !i.pull_request)
              .map((i) => ({
                id: String(i.id),
                number: i.number,
                title: i.title,
                state: i.state,
                author: i.user?.login || '',
                html_url: isSafeHttpUrl(i.html_url) ? i.html_url : '',
                updated_at: i.updated_at || '',
              }))
          : [],
      };
    },

    // -------- Google Drive --------
    async listGoogleDriveFiles(accessToken, { q = '', pageSize = 25 } = {}) {
      const params = new URLSearchParams({
        pageSize: String(Math.min(50, Math.max(1, pageSize))),
        fields: 'files(id,name,mimeType,size,modifiedTime,webViewLink,iconLink)',
      });
      if (q) {
        const safeQ = String(q).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
        params.set('q', `name contains '${safeQ}' and trashed = false`);
      } else {
        params.set('q', 'trashed = false');
      }
      const res = await requestJson(
        `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!res.ok) throw new Error(res.data?.error?.message || `Google Drive list failed (HTTP ${res.status}).`);
      return (res.data.files || []).map((f) => ({
        id: f.id,
        name: f.name,
        mime_type: f.mimeType || 'application/octet-stream',
        size: Number(f.size) || 0,
        modified_at: f.modifiedTime || '',
        web_url: isSafeHttpUrl(f.webViewLink) ? f.webViewLink : '',
        provider: 'google_drive',
      }));
    },

    // -------- OneDrive --------
    async listOneDriveFiles(accessToken, { q = '' } = {}) {
      const endpoint = q
        ? `https://graph.microsoft.com/v1.0/me/drive/root/search(q='${encodeURIComponent(String(q).slice(0, 120))}')?$top=25`
        : 'https://graph.microsoft.com/v1.0/me/drive/root/children?$top=25';
      const res = await requestJson(endpoint, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) throw new Error(res.data?.error?.message || `OneDrive list failed (HTTP ${res.status}).`);
      return (res.data.value || []).map((f) => ({
        id: f.id,
        name: f.name,
        mime_type: f.file?.mimeType || (f.folder ? 'application/vnd.folder' : 'application/octet-stream'),
        size: Number(f.size) || 0,
        modified_at: f.lastModifiedDateTime || '',
        web_url: isSafeHttpUrl(f.webUrl) ? f.webUrl : '',
        provider: 'onedrive',
      }));
    },
  };
}

function buildRfc2822Message({ to, subject, body }) {
  const safeTo = String(to || '').replace(/[\r\n]/g, '').trim();
  const safeSubject = String(subject || '').replace(/[\r\n]/g, '').trim();
  if (!safeTo) throw new Error('Recipient email address is required.');
  const rawMessage = [
    `To: ${safeTo}`,
    `Subject: ${safeSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    '',
    String(body || ''),
  ].join('\r\n');
  return Buffer.from(rawMessage, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
