import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractIntegrationError,
  filterIntegrations,
  getDeliveryStatusMeta,
  getStatusMeta,
  isSafeExternalLink,
  validateWebhookClientUrl,
} from './integrationHelpers.js';

test('getStatusMeta and getDeliveryStatusMeta map known and unknown statuses safely', () => {
  assert.equal(getStatusMeta('connected').label, 'Connected');
  assert.equal(getStatusMeta('not_configured').label, 'Setup Required');
  assert.equal(getStatusMeta('error').label, 'Connection Error');
  assert.equal(getStatusMeta('unknown').label, 'Disconnected');

  assert.equal(getDeliveryStatusMeta('delivered').label, 'Delivered');
  assert.equal(getDeliveryStatusMeta('failed').label, 'Failed');
  assert.equal(getDeliveryStatusMeta('other').label, 'Pending');
});

test('filterIntegrations filters by category, status, and search query', () => {
  const sample = [
    { provider: 'google_calendar', name: 'Google Calendar', category: 'calendar', status: 'connected', description: 'Sync meetings' },
    { provider: 'github', name: 'GitHub', category: 'developer', status: 'not_configured', description: 'Pull requests' },
    { provider: 'slack', name: 'Slack', category: 'communication', status: 'disconnected', description: 'Channel alerts' },
  ];
  assert.equal(filterIntegrations(sample, { category: 'developer' }).length, 1);
  assert.equal(filterIntegrations(sample, { status: 'connected' }).length, 1);
  assert.equal(filterIntegrations(sample, { query: 'pull' })[0].provider, 'github');
});

test('validateWebhookClientUrl blocks non-https and local/internal hosts', () => {
  assert.equal(validateWebhookClientUrl('https://hooks.example.com/teamflow'), '');
  assert.ok(validateWebhookClientUrl('http://hooks.example.com/teamflow').length > 0);
  assert.ok(validateWebhookClientUrl('https://localhost/hook').length > 0);
  assert.ok(validateWebhookClientUrl('https://127.0.0.1/hook').length > 0);
  assert.ok(validateWebhookClientUrl('not-a-url').length > 0);
});

test('isSafeExternalLink allows http/https and rejects javascript/data schemes', () => {
  assert.equal(isSafeExternalLink('https://github.com/org/repo'), true);
  assert.equal(isSafeExternalLink('javascript:alert(1)'), false);
  assert.equal(isSafeExternalLink('data:text/html,hi'), false);
});

test('extractIntegrationError prefers backend message field', () => {
  assert.equal(
    extractIntegrationError({ response: { data: { message: 'Missing credentials' } } }),
    'Missing credentials'
  );
  assert.equal(extractIntegrationError(new Error('Network down')), 'Network down');
});
