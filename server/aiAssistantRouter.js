import express from 'express';
import { ApiError } from './organizationsStore.js';
import { AiServiceError } from './geminiService.js';
import { resolveRequestActorId } from './requestAuth.js';

function getActorId(req) {
  return resolveRequestActorId(req, { fallback: 1 });
}

function handle(fn) {
  return async (req, res) => {
    try {
      await fn(req, res, getActorId(req));
    } catch (err) {
      if (err instanceof AiServiceError) {
        return res.status(err.status).json({
          status: 'error',
          code: err.code,
          message: err.message,
        });
      }
      if (err instanceof ApiError) {
        return res.status(err.status).json({
          status: 'error',
          message: err.message,
          ...(err.fields ? { errors: err.fields } : {}),
        });
      }
      console.error('AI Assistant API error:', err);
      return res.status(500).json({ status: 'error', message: 'Unexpected server error.' });
    }
  };
}

export function mountAiAssistantRoutes(app, store) {
  const router = express.Router();

  router.get('/status', handle((_req, res) => {
    res.status(200).json(store.getStatus());
  }));

  // Conversations
  router.get('/conversations', handle((req, res, actorId) => {
    res.status(200).json(store.listConversations(actorId, req.query || {}));
  }));
  router.post('/conversations', handle((req, res, actorId) => {
    res.status(201).json(store.createConversation(req.body || {}, actorId));
  }));
  router.get('/conversations/:id', handle((req, res, actorId) => {
    res.status(200).json(store.getConversation(req.params.id, actorId));
  }));
  router.patch('/conversations/:id', handle((req, res, actorId) => {
    res.status(200).json(store.updateConversation(req.params.id, req.body || {}, actorId));
  }));
  router.delete('/conversations/:id', handle((req, res, actorId) => {
    store.deleteConversation(req.params.id, actorId);
    res.status(204).end();
  }));
  router.post('/conversations/:id/messages', handle(async (req, res, actorId) => {
    const text = req.body?.content ?? req.body?.prompt ?? '';
    const result = await store.sendMessage(req.params.id, text, actorId);
    res.status(201).json(result);
  }));
  router.post('/conversations/:id/messages/stream', async (req, res) => {
    const actorId = getActorId(req);
    const text = req.body?.content ?? req.body?.prompt ?? '';
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvent = (event, data) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const result = await store.streamMessage(req.params.id, text, actorId, (delta) => {
        writeEvent('delta', { text: delta });
      });
      writeEvent('done', result);
    } catch (err) {
      writeEvent('error', {
        code: err?.code || 'ERROR',
        message: err?.message || 'Unable to stream response.',
        status: err?.status || 500,
      });
    } finally {
      res.end();
    }
  });

  // Task Assistant
  router.get('/tasks/suggestions', handle((_req, res, actorId) => {
    res.status(200).json(store.getTaskSuggestions(actorId));
  }));
  router.post('/tasks/parse', handle(async (req, res, actorId) => {
    const out = await store.parseTaskPrompt(req.body?.prompt || '', actorId);
    res.status(200).json(out);
  }));
  router.post('/tasks/preview', handle((req, res, actorId) => {
    res.status(200).json(store.previewTask(req.body || {}, actorId));
  }));
  router.post('/tasks/execute', handle((req, res, actorId) => {
    res.status(201).json(store.executeConfirmedTask(req.body || {}, actorId));
  }));

  // Meeting Assistant (drafts only)
  router.post('/meetings/:id/summarize', handle(async (req, res, actorId) => {
    res.status(200).json(await store.summarizeMeeting(req.params.id, actorId));
  }));
  router.post('/meetings/:id/agenda', handle(async (req, res, actorId) => {
    res.status(200).json(await store.generateMeetingAgenda(req.params.id, req.body?.topics || '', actorId));
  }));
  router.post('/meetings/:id/action-items', handle(async (req, res, actorId) => {
    res.status(200).json(await store.summarizeMeeting(req.params.id, actorId));
  }));

  // Project Intelligence
  router.get('/projects/:id/insights', handle((req, res, actorId) => {
    res.status(200).json(store.getProjectInsights(req.params.id, actorId));
  }));
  router.post('/projects/:id/analyze', handle(async (req, res, actorId) => {
    res.status(200).json(await store.analyzeProject(req.params.id, actorId));
  }));

  // Workload Insights
  router.get('/teams/:id/insights', handle((req, res, actorId) => {
    res.status(200).json(store.getTeamInsights(req.params.id, actorId));
  }));
  router.get('/employees/:id/workload-insights', handle((req, res, actorId) => {
    res.status(200).json(store.getEmployeeWorkloadInsights(req.params.id, actorId));
  }));

  // Document Assistant
  router.post('/files/:id/summarize', handle(async (req, res, actorId) => {
    res.status(200).json(await store.summarizeFile(req.params.id, actorId));
  }));
  router.post('/files/:id/ask', handle(async (req, res, actorId) => {
    res.status(200).json(await store.askFile(req.params.id, req.body?.question || '', actorId));
  }));

  // Usage & Cost
  router.get('/usage', handle((_req, res, actorId) => {
    res.status(200).json(store.getUsage(actorId));
  }));

  app.use('/api/ai', router);
}
