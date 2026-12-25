import express from 'express';
import { ApiError } from './organizationsStore.js';
import {
  STATE_COOKIE_NAME,
  isAllowedRequestOrigin,
  parseCookies,
  renderOAuthCallbackHtml,
} from './integrationSecurity.js';
import { assertRequestOrgAccess, resolveRequestActorId } from './requestAuth.js';

function getActorId(req) {
  return resolveRequestActorId(req, { fallback: 1 });
}

function getOrgId(req) {
  const raw = req.query.organization ?? req.body?.organization;
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function rejectDemoAccount(req) {
  if (req.user?.is_demo) {
    throw new ApiError(403, 'Demo accounts cannot modify external integrations, webhooks, or credentials.');
  }
}

function handle(fn, { disallowDemo = false } = {}) {
  return async (req, res) => {
    try {
      if (disallowDemo) rejectDemoAccount(req);
      const orgId = getOrgId(req);
      if (orgId != null) assertRequestOrgAccess(req, orgId);
      await fn(req, res, getActorId(req));
    } catch (err) {
      if (err instanceof ApiError) {
        return res.status(err.status).json({
          status: 'error',
          message: err.message,
          ...(err.fields ? { errors: err.fields } : {}),
        });
      }
      console.error('Integrations API error:', err?.message || err);
      return res.status(500).json({ status: 'error', message: 'Unexpected integration server error.' });
    }
  };
}

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none',
  path: '/',
};

function clearStateCookie(res) {
  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);
}

export function mountIntegrationsRoutes(app, store) {
  const router = express.Router();

  // -------- Integration Management --------
  router.get('/available', handle((req, res, actorId) => {
    res.status(200).json(store.getProviderCatalog(actorId, getOrgId(req)));
  }));

  router.get('/activity', handle((req, res, actorId) => {
    res.status(200).json(
      store.listActivities(actorId, getOrgId(req), {
        provider: String(req.query.provider || ''),
        status: String(req.query.status || ''),
        limit: Number(req.query.limit || 40),
        offset: Number(req.query.offset || 0),
      })
    );
  }));

  // External resource routes placed before /:id
  router.get('/google-calendar/calendars', handle(async (req, res, actorId) => {
    res.status(200).json(await store.listGoogleCalendars(actorId, getOrgId(req)));
  }));

  router.get('/gmail/messages', handle(async (req, res, actorId) => {
    res.status(200).json(await store.searchGmail(actorId, getOrgId(req), String(req.query.q || '')));
  }));
  router.get('/gmail/messages/:messageId', handle(async (req, res, actorId) => {
    res.status(200).json(await store.getGmailMessage(actorId, getOrgId(req), req.params.messageId));
  }));
  router.post('/gmail/drafts', handle(async (req, res, actorId) => {
    res.status(201).json(await store.createGmailDraft(actorId, getOrgId(req), req.body || {}));
  }));
  router.post('/gmail/send', handle(async (req, res, actorId) => {
    res.status(200).json(await store.sendGmail(actorId, getOrgId(req), req.body || {}));
  }));
  router.post('/gmail/create-task', handle((req, res, actorId) => {
    res.status(201).json(store.createTaskFromEmail(actorId, getOrgId(req), req.body || {}));
  }));

  router.get('/slack/channels', handle(async (req, res, actorId) => {
    res.status(200).json(await store.listSlackChannels(actorId, getOrgId(req)));
  }));
  router.post('/slack/notify', handle(async (req, res, actorId) => {
    const orgId = getOrgId(req) || 1;
    const result = await store.sendSlackNotification(orgId, {
      channel: req.body?.channel,
      text: req.body?.text || '',
      dedupKey: req.body?.dedup_key || null,
      actorId,
    });
    res.status(result.delivered ? 200 : 400).json(result);
  }));

  router.get('/microsoft-teams/destinations', handle(async (req, res, actorId) => {
    res.status(200).json(await store.listTeamsDestinations(actorId, getOrgId(req)));
  }));
  router.post('/microsoft-teams/notify', handle(async (req, res, actorId) => {
    const orgId = getOrgId(req) || 1;
    const result = await store.sendTeamsNotification(orgId, {
      teamId: req.body?.team_id,
      channelId: req.body?.channel_id,
      text: req.body?.text || '',
      dedupKey: req.body?.dedup_key || null,
      actorId,
    });
    res.status(result.delivered ? 200 : 400).json(result);
  }));

  router.get('/github/repositories', handle(async (req, res, actorId) => {
    res.status(200).json(await store.listGitHubRepositories(actorId, getOrgId(req)));
  }));
  router.get('/github/pull-requests', handle(async (req, res, actorId) => {
    res.status(200).json(
      await store.listGitHubPullRequests(
        actorId,
        getOrgId(req),
        String(req.query.repo || ''),
        String(req.query.state || 'open')
      )
    );
  }));
  router.get('/github/repo-details', handle(async (req, res, actorId) => {
    res.status(200).json(
      await store.getGitHubRepoDetails(actorId, getOrgId(req), String(req.query.repo || ''))
    );
  }));
  router.post('/github/link-repository', handle((req, res, actorId) => {
    res.status(201).json(store.linkGitHubRepoToProject(actorId, req.body || {}));
  }));
  router.post('/github/link-task', handle((req, res, actorId) => {
    res.status(201).json(store.linkGitHubItemToTask(actorId, req.body || {}));
  }));
  router.get('/tasks/:taskId/links', handle((req, res, actorId) => {
    res.status(200).json(store.listTaskGitHubLinks(req.params.taskId, actorId));
  }));

  router.get('/google-drive/files', handle(async (req, res, actorId) => {
    res.status(200).json(
      await store.listExternalFiles('google_drive', actorId, getOrgId(req), String(req.query.q || ''))
    );
  }));
  router.get('/onedrive/files', handle(async (req, res, actorId) => {
    res.status(200).json(
      await store.listExternalFiles('onedrive', actorId, getOrgId(req), String(req.query.q || ''))
    );
  }));
  router.post('/storage/attach-reference', handle((req, res, actorId) => {
    res.status(201).json(store.attachExternalFileReference(actorId, req.body || {}));
  }));

  // OAuth Start & Connect
  router.get('/:provider/oauth/start', handle((req, res, actorId) => {
    const out = store.startOAuthFlow(req.params.provider, actorId, getOrgId(req));
    res.cookie(STATE_COOKIE_NAME, out.nonce, {
      ...STATE_COOKIE_BASE,
      maxAge: 10 * 60 * 1000,
    });
    res.status(200).json({
      provider: out.provider,
      url: out.authorization_url,
      authorization_url: out.authorization_url,
      redirect_uri: out.redirect_uri,
      scopes: out.scopes,
    });
  }, { disallowDemo: true }));

  router.post('/:provider/connect', handle((req, res, actorId) => {
    const out = store.initiateConnect(req.params.provider, actorId, getOrgId(req));
    res.cookie(STATE_COOKIE_NAME, out.nonce, {
      ...STATE_COOKIE_BASE,
      maxAge: 10 * 60 * 1000,
    });
    res.status(200).json({
      provider: out.provider,
      url: out.authorization_url,
      authorization_url: out.authorization_url,
      redirect_uri: out.redirect_uri,
      scopes: out.scopes,
    });
  }, { disallowDemo: true }));

  // List & Detail
  router.get('/', handle((req, res, actorId) => {
    res.status(200).json(store.listConnections(actorId, getOrgId(req)));
  }));

  router.get('/:id', handle((req, res, actorId) => {
    res.status(200).json(store.getConnectionDetails(req.params.id, actorId));
  }));

  router.post('/:id/disconnect', handle(async (req, res, actorId) => {
    if (req.headers.origin && !isAllowedRequestOrigin(req.headers.origin)) {
      return res.status(403).json({ status: 'error', message: 'Forbidden origin.' });
    }
    res.status(200).json(await store.disconnectConnection(req.params.id, actorId));
  }, { disallowDemo: true }));

  router.post('/:id/test', handle(async (req, res, actorId) => {
    res.status(200).json(await store.testConnection(req.params.id, actorId));
  }, { disallowDemo: true }));

  router.post('/:id/refresh', handle(async (req, res, actorId) => {
    res.status(200).json(await store.refreshConnectionToken(req.params.id, actorId));
  }, { disallowDemo: true }));

  router.patch('/:id/settings', handle((req, res, actorId) => {
    res.status(200).json(store.updateConnectionSettings(req.params.id, req.body || {}, actorId));
  }, { disallowDemo: true }));

  router.post('/:id/sync', handle(async (req, res, actorId) => {
    res.status(200).json(await store.syncConnection(req.params.id, actorId, req.body || {}));
  }, { disallowDemo: true }));

  router.get('/:id/sync-history', handle((req, res, actorId) => {
    res.status(200).json(
      store.listSyncHistory(req.params.id, actorId, {
        limit: Number(req.query.limit || 50),
        offset: Number(req.query.offset || 0),
      })
    );
  }));

  app.use('/api/integrations', router);

  // -------- Centralized OAuth Callback Handler (popup-safe HTML) --------
  const oauthCallbackHandler = async (req, res) => {
    const cookies = parseCookies(req.headers.cookie || '');
    const stateNonce = cookies[STATE_COOKIE_NAME];
    clearStateCookie(res);

    const code = typeof req.query.code === 'string' ? req.query.code : '';
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const error = typeof req.query.error === 'string' ? req.query.error : '';
    const providerHint = req.params?.provider ? String(req.params.provider) : '';

    try {
      const conn = await store.completeOAuthCallback({
        providerHint,
        code,
        state,
        cookieNonce: stateNonce,
        error,
      });
      res.status(200).type('html').send(renderOAuthCallbackHtml(true, { provider: conn.provider }));
    } catch (err) {
      // Avoid 502/503/504 on callback HTML so proxy does not intercept with warmup.html
      const status = err instanceof ApiError && err.status < 500 ? err.status : 400;
      res
        .status(status)
        .type('html')
        .send(
          renderOAuthCallbackHtml(false, {
            provider: providerHint,
            errorMessage: err?.message || 'OAuth callback verification failed.',
          })
        );
    }
  };

  app.get(['/auth/callback', '/auth/callback/'], oauthCallbackHandler);
  app.get(
    ['/api/integrations/:provider/oauth/callback', '/api/integrations/:provider/oauth/callback/'],
    oauthCallbackHandler
  );

  // -------- Outgoing Webhooks CRUD & Delivery Management --------
  const webhooksRouter = express.Router();

  webhooksRouter.get('/', handle((req, res, actorId) => {
    res.status(200).json(store.listWebhooks(actorId, getOrgId(req)));
  }));

  webhooksRouter.post('/', handle((req, res, actorId) => {
    res.status(201).json(store.createWebhook(req.body || {}, actorId, getOrgId(req)));
  }, { disallowDemo: true }));

  webhooksRouter.patch('/:id', handle((req, res, actorId) => {
    res.status(200).json(store.updateWebhook(req.params.id, req.body || {}, actorId));
  }, { disallowDemo: true }));

  webhooksRouter.post('/:id/rotate-secret', handle((req, res, actorId) => {
    res.status(200).json(store.rotateWebhookSecret(req.params.id, actorId));
  }, { disallowDemo: true }));

  webhooksRouter.delete('/:id', handle((req, res, actorId) => {
    store.deleteWebhook(req.params.id, actorId);
    res.status(204).end();
  }, { disallowDemo: true }));

  webhooksRouter.get('/:id/deliveries', handle((req, res, actorId) => {
    res.status(200).json(
      store.listWebhookDeliveries(req.params.id, actorId, {
        limit: Number(req.query.limit || 50),
        offset: Number(req.query.offset || 0),
      })
    );
  }));

  webhooksRouter.post('/:id/retry', handle(async (req, res, actorId) => {
    res.status(200).json(
      await store.retryWebhookDelivery(req.params.id, actorId, req.body?.delivery_id || null)
    );
  }, { disallowDemo: true }));

  app.use('/api/webhooks', webhooksRouter);

  // -------- Incoming Provider Webhooks (Raw body signature-verified) --------
  app.post(
    ['/api/integrations/webhooks/github', '/api/integrations/webhooks/github/'],
    express.raw({ type: '*/*', limit: '2mb' }),
    (req, res) => {
      try {
        const rawBody = Buffer.isBuffer(req.body)
          ? req.body.toString('utf8')
          : typeof req.body === 'string'
            ? req.body
            : JSON.stringify(req.body || {});
        const result = store.handleIncomingGitHubWebhook({
          rawBody,
          signatureHeader: req.headers['x-hub-signature-256'],
          eventType: String(req.headers['x-github-event'] || ''),
          deliveryId: String(req.headers['x-github-delivery'] || ''),
        });
        res.status(200).json(result);
      } catch (err) {
        const status = err instanceof ApiError ? err.status : 400;
        res.status(status).json({ status: 'error', message: err?.message || 'Webhook rejected.' });
      }
    }
  );

  app.post(
    ['/api/integrations/webhooks/slack', '/api/integrations/webhooks/slack/'],
    express.raw({ type: '*/*', limit: '1mb' }),
    (req, res) => {
      try {
        const rawBody = Buffer.isBuffer(req.body)
          ? req.body.toString('utf8')
          : typeof req.body === 'string'
            ? req.body
            : JSON.stringify(req.body || {});
        const result = store.handleIncomingSlackWebhook({
          rawBody,
          timestampHeader: req.headers['x-slack-request-timestamp'],
          signatureHeader: req.headers['x-slack-signature'],
        });
        res.status(200).json(result);
      } catch (err) {
        const status = err instanceof ApiError ? err.status : 400;
        res.status(status).json({ status: 'error', message: err?.message || 'Slack webhook rejected.' });
      }
    }
  );
}
