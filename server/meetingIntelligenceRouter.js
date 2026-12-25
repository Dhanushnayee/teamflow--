import express from 'express';
import { ApiError } from './organizationsStore.js';
import { resolveRequestActorId } from './requestAuth.js';

function getActorId(req) {
  return resolveRequestActorId(req, { fallback: 1 });
}

function handle(fn) {
  return (req, res) => {
    try {
      fn(req, res, getActorId(req));
    } catch (err) {
      if (err instanceof ApiError) {
        return res.status(err.status).json({
          status: 'error',
          message: err.message,
          ...(err.fields ? { errors: err.fields } : {}),
        });
      }
      console.error('Meeting Intelligence API error:', err);
      return res.status(500).json({ status: 'error', message: 'Unexpected server error.' });
    }
  };
}

export function mountMeetingIntelligenceRoutes(app, store) {
  const router = express.Router();

  // Meeting metadata (type, organizer, attached managed files)
  router.get('/meetings/:id/metadata', handle((req, res, actorId) => {
    res.status(200).json(store.getMetadata(req.params.id, actorId));
  }));
  router.patch('/meetings/:id/metadata', handle((req, res, actorId) => {
    res.status(200).json(store.updateMetadata(req.params.id, req.body || {}, actorId));
  }));

  // Agenda
  router.get('/meetings/:id/agenda', handle((req, res, actorId) => {
    res.status(200).json(store.listAgenda(req.params.id, actorId));
  }));
  router.post('/meetings/:id/agenda', handle((req, res, actorId) => {
    res.status(201).json(store.addAgendaItem(req.params.id, req.body || {}, actorId));
  }));
  router.patch('/meeting-agenda/:id', handle((req, res, actorId) => {
    res.status(200).json(store.updateAgendaItem(req.params.id, req.body || {}, actorId));
  }));
  router.delete('/meeting-agenda/:id', handle((req, res, actorId) => {
    store.deleteAgendaItem(req.params.id, actorId);
    res.status(204).end();
  }));

  // Minutes
  router.get('/meeting-minutes', handle((req, res, actorId) => {
    res.status(200).json(store.listAllMinutes(req.query || {}, actorId));
  }));
  router.get('/meetings/:id/minutes', handle((req, res, actorId) => {
    res.status(200).json(store.listMinutes(req.params.id, actorId));
  }));
  router.post('/meetings/:id/minutes', handle((req, res, actorId) => {
    res.status(201).json(store.createMinutes(req.params.id, req.body || {}, actorId));
  }));
  router.patch('/meeting-minutes/:id', handle((req, res, actorId) => {
    res.status(200).json(store.updateMinutes(req.params.id, req.body || {}, actorId));
  }));
  router.post('/meeting-minutes/:id/publish', handle((req, res, actorId) => {
    res.status(200).json(store.publishMinutes(req.params.id, actorId));
  }));

  // Decisions
  router.get('/decisions', handle((req, res, actorId) => {
    res.status(200).json(store.listDecisions(req.query || {}, actorId));
  }));
  router.post('/decisions', handle((req, res, actorId) => {
    res.status(201).json(store.createDecision(req.body || {}, actorId));
  }));
  router.patch('/decisions/:id', handle((req, res, actorId) => {
    res.status(200).json(store.updateDecision(req.params.id, req.body || {}, actorId));
  }));
  router.post('/decisions/:id/approve', handle((req, res, actorId) => {
    res.status(200).json(store.transitionDecision(req.params.id, 'APPROVED', actorId));
  }));
  router.post('/decisions/:id/reject', handle((req, res, actorId) => {
    res.status(200).json(store.transitionDecision(req.params.id, 'REJECTED', actorId));
  }));

  // Action Items
  router.get('/meetings/:id/action-items', handle((req, res, actorId) => {
    res.status(200).json(store.listActionItems(req.params.id, actorId));
  }));
  router.post('/meetings/:id/action-items', handle((req, res, actorId) => {
    res.status(201).json(store.createActionItem(req.params.id, req.body || {}, actorId));
  }));
  router.patch('/meeting-action-items/:id', handle((req, res, actorId) => {
    res.status(200).json(store.updateActionItem(req.params.id, req.body || {}, actorId));
  }));
  router.post('/meeting-action-items/:id/create-task', handle((req, res, actorId) => {
    const result = store.createTaskFromActionItem(req.params.id, actorId);
    res.status(result.created ? 201 : 200).json(result);
  }));

  // Attendance
  router.get('/meetings/:id/attendance', handle((req, res, actorId) => {
    res.status(200).json(store.getAttendance(req.params.id, actorId));
  }));
  router.patch('/meetings/:id/attendance', handle((req, res, actorId) => {
    res.status(200).json(store.updateAttendance(req.params.id, req.body || {}, actorId));
  }));
  router.get('/meetings/:id/attendance/export', handle((req, res, actorId) => {
    const csv = store.exportAttendanceCsv(req.params.id, actorId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename="meeting-${Number(req.params.id)}-attendance.csv"`);
    res.status(200).send(csv);
  }));

  // Activity
  router.get('/meetings/:id/activity', handle((req, res, actorId) => {
    res.status(200).json(store.listActivity(req.params.id, actorId));
  }));

  // Analytics
  router.get('/meeting-analytics', handle((req, res, actorId) => {
    res.status(200).json(store.getAnalytics(req.query || {}, actorId));
  }));

  app.use('/api', router);
}
