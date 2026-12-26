import { apiClient } from './api.js';
import { DEMO_ACTOR_ID } from '../utils/taskHelpers.js';

function opts({ actorId = DEMO_ACTOR_ID, orgId = null, signal = undefined, params = {} } = {}) {
  return {
    withCredentials: true,
    signal,
    headers: actorId ? { 'X-TeamFlow-Actor-Id': String(actorId) } : {},
    params: orgId ? { ...params, organization: orgId } : params,
  };
}

export async function listAvailableIntegrations(orgId, actorId = DEMO_ACTOR_ID, signal) {
  const res = await apiClient.get('/integrations/available/', opts({ actorId, orgId, signal }));
  return res.data;
}

export async function listIntegrations(orgId, actorId = DEMO_ACTOR_ID, signal) {
  const res = await apiClient.get('/integrations/', opts({ actorId, orgId, signal }));
  return res.data;
}

export async function getIntegrationDetails(connectionId, actorId = DEMO_ACTOR_ID, signal) {
  const res = await apiClient.get(`/integrations/${connectionId}/`, opts({ actorId, signal }));
  return res.data;
}

export async function startProviderOAuth(provider, orgId, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(
    `/integrations/${encodeURIComponent(provider)}/oauth/start/`,
    opts({ actorId, orgId })
  );
  return res.data;
}

export async function disconnectIntegration(connectionId, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(
    `/integrations/${connectionId}/disconnect/`,
    {},
    opts({ actorId })
  );
  return res.data;
}

export async function testIntegrationConnection(connectionId, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/integrations/${connectionId}/test/`, {}, opts({ actorId }));
  return res.data;
}

export async function refreshIntegrationToken(connectionId, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/integrations/${connectionId}/refresh/`, {}, opts({ actorId }));
  return res.data;
}

export async function updateIntegrationSettings(connectionId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.patch(
    `/integrations/${connectionId}/settings/`,
    payload,
    opts({ actorId })
  );
  return res.data;
}

export async function syncIntegrationNow(connectionId, payload = {}, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(
    `/integrations/${connectionId}/sync/`,
    payload,
    { ...opts({ actorId }), timeout: 30000 }
  );
  return res.data;
}

export async function getIntegrationSyncHistory(connectionId, params = {}, actorId = DEMO_ACTOR_ID, signal) {
  const res = await apiClient.get(
    `/integrations/${connectionId}/sync-history/`,
    opts({ actorId, params, signal })
  );
  return res.data;
}

export async function listIntegrationActivities(orgId, params = {}, actorId = DEMO_ACTOR_ID, signal) {
  const res = await apiClient.get('/integrations/activity/', opts({ actorId, orgId, params, signal }));
  return res.data;
}

// External provider resource APIs
export async function listGoogleCalendars(orgId, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get('/integrations/google-calendar/calendars/', opts({ actorId, orgId }));
  return res.data;
}

export async function searchGmailMessages(orgId, q = '', actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get('/integrations/gmail/messages/', opts({ actorId, orgId, params: { q } }));
  return res.data;
}

export async function createTaskFromEmail(orgId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post('/integrations/gmail/create-task/', payload, opts({ actorId, orgId }));
  return res.data;
}

export async function listSlackChannels(orgId, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get('/integrations/slack/channels/', opts({ actorId, orgId }));
  return res.data;
}

export async function listTeamsDestinations(orgId, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get('/integrations/microsoft-teams/destinations/', opts({ actorId, orgId }));
  return res.data;
}

export async function listGitHubRepositories(orgId, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get('/integrations/github/repositories/', opts({ actorId, orgId }));
  return res.data;
}

export async function listGitHubPullRequests(orgId, repo, state = 'open', actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(
    '/integrations/github/pull-requests/',
    opts({ actorId, orgId, params: { repo, state } })
  );
  return res.data;
}

export async function listDriveFiles(orgId, q = '', actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get('/integrations/google-drive/files/', opts({ actorId, orgId, params: { q } }));
  return res.data;
}

export async function listOneDriveFiles(orgId, q = '', actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get('/integrations/onedrive/files/', opts({ actorId, orgId, params: { q } }));
  return res.data;
}

export async function linkGitHubRepo(payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post('/integrations/github/link-repository/', payload, opts({ actorId }));
  return res.data;
}

export async function linkGitHubTask(payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post('/integrations/github/link-task/', payload, opts({ actorId }));
  return res.data;
}

export async function listTaskExternalLinks(taskId, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.get(`/integrations/tasks/${taskId}/links/`, opts({ actorId }));
  return res.data;
}

// Webhooks CRUD & Delivery
export async function listWebhooks(orgId, actorId = DEMO_ACTOR_ID, signal) {
  const res = await apiClient.get('/webhooks/', opts({ actorId, orgId, signal }));
  return res.data;
}

export async function createWebhook(orgId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post('/webhooks/', payload, opts({ actorId, orgId }));
  return res.data;
}

export async function updateWebhook(webhookId, payload, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.patch(`/webhooks/${webhookId}/`, payload, opts({ actorId }));
  return res.data;
}

export async function rotateWebhookSecret(webhookId, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(`/webhooks/${webhookId}/rotate-secret/`, {}, opts({ actorId }));
  return res.data;
}

export async function deleteWebhook(webhookId, actorId = DEMO_ACTOR_ID) {
  await apiClient.delete(`/webhooks/${webhookId}/`, opts({ actorId }));
}

export async function listWebhookDeliveries(webhookId, params = {}, actorId = DEMO_ACTOR_ID, signal) {
  const res = await apiClient.get(
    `/webhooks/${webhookId}/deliveries/`,
    opts({ actorId, params, signal })
  );
  return res.data;
}

export async function retryWebhookDeliveries(webhookId, deliveryId = null, actorId = DEMO_ACTOR_ID) {
  const res = await apiClient.post(
    `/webhooks/${webhookId}/retry/`,
    deliveryId ? { delivery_id: deliveryId } : {},
    opts({ actorId })
  );
  return res.data;
}
