import express from 'express';
import { ApiError } from './organizationsStore.js';
import { resolveRequestActorId } from './requestAuth.js';

function resolveActorId(req) {
  return resolveRequestActorId(req, { fallback: 1 });
}

function handle(fn) {
  return (req, res) => {
    try {
      fn(req, res, { actorId: resolveActorId(req) });
    } catch (error) {
      if (error instanceof ApiError) {
        return res.status(error.status).json({
          status: 'error',
          message: error.message,
          ...(error.fields ? { errors: error.fields } : {}),
        });
      }
      return res.status(500).json({
        status: 'error',
        message: 'Unexpected server error while processing notification request.',
      });
    }
  };
}

export function createNotificationsRouter(notificationsStore) {
  const router = express.Router();

  router.get('/', handle((req, res, { actorId }) => {
    res.status(200).json(notificationsStore.listNotifications(req.query, actorId));
  }));

  router.get('/unread-count', handle((_req, res, { actorId }) => {
    res.status(200).json(notificationsStore.getUnreadCount(actorId));
  }));

  router.post('/read-all', handle((_req, res, { actorId }) => {
    res.status(200).json(notificationsStore.markAllRead(actorId));
  }));

  router.get('/archived', handle((req, res, { actorId }) => {
    res.status(200).json(
      notificationsStore.listNotifications(req.query, actorId, { archivedOnly: true })
    );
  }));

  router.delete('/clear-read', handle((_req, res, { actorId }) => {
    res.status(200).json(notificationsStore.clearRead(actorId));
  }));

  router.get('/preferences', handle((_req, res, { actorId }) => {
    res.status(200).json(notificationsStore.getPreferences(actorId));
  }));

  router.patch('/preferences', handle((req, res, { actorId }) => {
    res.status(200).json(notificationsStore.updatePreferences(req.body || {}, actorId));
  }));

  router.get('/:id', handle((req, res, { actorId }) => {
    res.status(200).json(notificationsStore.getNotification(req.params.id, actorId));
  }));

  router.delete('/:id', handle((req, res, { actorId }) => {
    notificationsStore.deleteNotification(req.params.id, actorId);
    res.status(204).end();
  }));

  router.post('/:id/read', handle((req, res, { actorId }) => {
    res.status(200).json(notificationsStore.markRead(req.params.id, actorId));
  }));

  router.post('/:id/archive', handle((req, res, { actorId }) => {
    res.status(200).json(notificationsStore.archiveNotification(req.params.id, actorId));
  }));

  return router;
}

export function createActivityRouter(notificationsStore) {
  const router = express.Router();

  router.get('/', handle((req, res, { actorId }) => {
    res.status(200).json(notificationsStore.buildActivityFeed(req.query, actorId));
  }));

  return router;
}
