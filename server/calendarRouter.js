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
        message: 'Unexpected server error while processing calendar request.',
      });
    }
  };
}

export function createCalendarRouter(calendarStore) {
  const router = express.Router();

  router.get('/search', handle((req, res, { actorId }) => {
    res.status(200).json(calendarStore.search(req.query, actorId));
  }));

  router.get('/events', handle((req, res, { actorId }) => {
    res.status(200).json(calendarStore.listEvents(req.query, actorId));
  }));

  router.post('/events', handle((req, res, { actorId }) => {
    res.status(201).json(calendarStore.createEvent(req.body || {}, actorId));
  }));

  router.get('/events/:id', handle((req, res, { actorId }) => {
    res.status(200).json(calendarStore.getEvent(req.params.id, actorId));
  }));

  router.patch('/events/:id', handle((req, res, { actorId }) => {
    res.status(200).json(calendarStore.updateEvent(req.params.id, req.body || {}, actorId));
  }));

  router.delete('/events/:id', handle((req, res, { actorId }) => {
    calendarStore.deleteEvent(req.params.id, actorId);
    res.status(204).end();
  }));

  router.get('/events/:id/participants', handle((req, res, { actorId }) => {
    res.status(200).json(calendarStore.listParticipants(req.params.id, actorId));
  }));

  router.post('/events/:id/participants', handle((req, res, { actorId }) => {
    res.status(201).json(calendarStore.addParticipant(req.params.id, req.body || {}, actorId));
  }));

  router.patch('/events/:id/participants/:participantId', handle((req, res, { actorId }) => {
    res.status(200).json(
      calendarStore.updateParticipant(req.params.id, req.params.participantId, req.body || {}, actorId)
    );
  }));

  router.delete('/events/:id/participants/:participantId', handle((req, res, { actorId }) => {
    calendarStore.removeParticipant(req.params.id, req.params.participantId, actorId);
    res.status(204).end();
  }));

  router.get('/month', handle((req, res, { actorId }) => {
    res.status(200).json(calendarStore.listEvents(req.query, actorId));
  }));
  router.get('/week', handle((req, res, { actorId }) => {
    res.status(200).json(calendarStore.listEvents(req.query, actorId));
  }));
  router.get('/day', handle((req, res, { actorId }) => {
    res.status(200).json(calendarStore.listEvents(req.query, actorId));
  }));
  router.get('/my-events', handle((req, res, { actorId }) => {
    res.status(200).json(calendarStore.listEvents(req.query, actorId, { scope: 'my' }));
  }));
  router.get('/team-events', handle((req, res, { actorId }) => {
    res.status(200).json(calendarStore.listEvents(req.query, actorId, { scope: 'team' }));
  }));
  router.get('/project-events', handle((req, res, { actorId }) => {
    res.status(200).json(calendarStore.listEvents(req.query, actorId, { scope: 'project' }));
  }));
  router.get('/organization-events', handle((req, res, { actorId }) => {
    res.status(200).json(calendarStore.listEvents(req.query, actorId, { scope: 'organization' }));
  }));

  router.get('/reminders', handle((_req, res, { actorId }) => {
    res.status(200).json(calendarStore.listReminders(actorId));
  }));
  router.post('/reminders', handle((req, res, { actorId }) => {
    res.status(201).json(calendarStore.createReminder(req.body || {}, actorId));
  }));
  router.patch('/reminders/:id', handle((req, res, { actorId }) => {
    res.status(200).json(calendarStore.updateReminder(req.params.id, req.body || {}, actorId));
  }));
  router.delete('/reminders/:id', handle((req, res, { actorId }) => {
    calendarStore.deleteReminder(req.params.id, actorId);
    res.status(204).end();
  }));

  return router;
}

export function createMeetingsRouter(calendarStore) {
  const router = express.Router();

  router.get('/', handle((req, res, { actorId }) => {
    res.status(200).json(calendarStore.listEvents(req.query, actorId, { onlyMeetings: true }));
  }));
  router.post('/', handle((req, res, { actorId }) => {
    res.status(201).json(calendarStore.createEvent(req.body || {}, actorId, { forceMeeting: true }));
  }));
  router.get('/:id', handle((req, res, { actorId }) => {
    res.status(200).json(calendarStore.getEvent(req.params.id, actorId));
  }));
  router.patch('/:id', handle((req, res, { actorId }) => {
    res.status(200).json(calendarStore.updateEvent(req.params.id, req.body || {}, actorId));
  }));
  router.delete('/:id', handle((req, res, { actorId }) => {
    calendarStore.deleteEvent(req.params.id, actorId);
    res.status(204).end();
  }));
  router.post('/:id/accept', handle((req, res, { actorId }) => {
    res.status(200).json(calendarStore.respondToMeeting(req.params.id, 'ACCEPTED', actorId));
  }));
  router.post('/:id/decline', handle((req, res, { actorId }) => {
    res.status(200).json(calendarStore.respondToMeeting(req.params.id, 'DECLINED', actorId));
  }));
  router.post('/:id/tentative', handle((req, res, { actorId }) => {
    res.status(200).json(calendarStore.respondToMeeting(req.params.id, 'TENTATIVE', actorId));
  }));
  router.post('/:id/cancel', handle((req, res, { actorId }) => {
    res.status(200).json(calendarStore.updateEvent(req.params.id, { status: 'CANCELLED' }, actorId));
  }));
  router.post('/:id/reschedule', handle((req, res, { actorId }) => {
    res.status(200).json(
      calendarStore.updateEvent(
        req.params.id,
        {
          start_datetime: req.body?.start_datetime,
          end_datetime: req.body?.end_datetime,
          status: 'SCHEDULED',
        },
        actorId
      )
    );
  }));

  return router;
}
