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
      console.error('Task automation API error:', err);
      return res.status(500).json({ status: 'error', message: 'Unexpected server error.' });
    }
  };
}

export function mountTaskAutomationRoutes(app, store) {
  const router = express.Router();

  // Subtasks
  router.get('/tasks/:id/subtasks', handle((req, res, actorId) => {
    res.status(200).json(store.listSubtasks(req.params.id, actorId));
  }));
  router.post('/tasks/:id/subtasks', handle((req, res, actorId) => {
    res.status(201).json(store.createSubtask(req.params.id, req.body || {}, actorId));
  }));
  router.patch('/subtasks/:id', handle((req, res, actorId) => {
    res.status(200).json(store.updateSubtask(req.params.id, req.body || {}, actorId));
  }));
  router.delete('/subtasks/:id', handle((req, res, actorId) => {
    store.deleteSubtask(req.params.id, actorId);
    res.status(204).end();
  }));

  // Checklists
  router.get('/tasks/:id/checklist', handle((req, res, actorId) => {
    res.status(200).json(store.listChecklist(req.params.id, actorId));
  }));
  router.post('/tasks/:id/checklist', handle((req, res, actorId) => {
    res.status(201).json(store.addChecklistItem(req.params.id, req.body || {}, actorId));
  }));
  router.patch('/checklist-items/:id', handle((req, res, actorId) => {
    res.status(200).json(store.updateChecklistItem(req.params.id, req.body || {}, actorId));
  }));
  router.delete('/checklist-items/:id', handle((req, res, actorId) => {
    store.deleteChecklistItem(req.params.id, actorId);
    res.status(204).end();
  }));

  // Dependencies & Related Tasks
  router.get('/tasks/:id/dependencies', handle((req, res, actorId) => {
    res.status(200).json(store.listDependencies(req.params.id, actorId));
  }));
  router.post('/tasks/:id/dependencies', handle((req, res, actorId) => {
    res.status(201).json(store.addDependency(req.params.id, req.body || {}, actorId));
  }));
  router.delete('/task-dependencies/:id', handle((req, res, actorId) => {
    store.deleteDependency(req.params.id, actorId);
    res.status(204).end();
  }));
  router.get('/tasks/:id/related', handle((req, res, actorId) => {
    res.status(200).json(store.listRelatedTasks(req.params.id, actorId));
  }));

  // Time tracking
  router.get('/tasks/:id/time-entries', handle((req, res, actorId) => {
    res.status(200).json(store.listTimeEntries(req.params.id, actorId));
  }));
  router.post('/tasks/:id/time-entries', handle((req, res, actorId) => {
    res.status(201).json(store.addTimeEntry(req.params.id, req.body || {}, actorId));
  }));
  router.delete('/time-entries/:id', handle((req, res, actorId) => {
    store.deleteTimeEntry(req.params.id, actorId);
    res.status(204).end();
  }));
  router.post('/tasks/:id/timer/start', handle((req, res, actorId) => {
    res.status(201).json(store.startTimer(req.params.id, req.body || {}, actorId));
  }));
  router.post('/tasks/:id/timer/pause', handle((req, res, actorId) => {
    res.status(200).json(store.pauseTimer(req.params.id, actorId));
  }));
  router.post('/tasks/:id/timer/stop', handle((req, res, actorId) => {
    res.status(200).json(store.stopTimer(req.params.id, actorId));
  }));

  // SLA
  router.get('/tasks/:id/sla', handle((req, res, actorId) => {
    res.status(200).json(store.getSLA(req.params.id, actorId));
  }));
  router.put('/tasks/:id/sla', handle((req, res, actorId) => {
    res.status(200).json(store.upsertSLA(req.params.id, req.body || {}, actorId));
  }));

  // Recurring Tasks
  router.get('/task-recurrences', handle((req, res, actorId) => {
    res.status(200).json(store.listRecurrences(req.query.organization, actorId));
  }));
  router.post('/task-recurrences', handle((req, res, actorId) => {
    res.status(201).json(store.createRecurrence(req.body || {}, actorId));
  }));
  router.patch('/task-recurrences/:id', handle((req, res, actorId) => {
    res.status(200).json(store.updateRecurrence(req.params.id, req.body || {}, actorId));
  }));
  router.post('/task-recurrences/:id/pause', handle((req, res, actorId) => {
    res.status(200).json(store.setRecurrenceStatus(req.params.id, 'paused', actorId));
  }));
  router.post('/task-recurrences/:id/resume', handle((req, res, actorId) => {
    res.status(200).json(store.setRecurrenceStatus(req.params.id, 'active', actorId));
  }));
  router.post('/task-recurrences/:id/cancel', handle((req, res, actorId) => {
    res.status(200).json(store.setRecurrenceStatus(req.params.id, 'cancelled', actorId));
  }));

  // Workflows
  router.get('/workflows', handle((req, res, actorId) => {
    res.status(200).json(store.listWorkflows(req.query.organization, actorId));
  }));
  router.post('/workflows', handle((req, res, actorId) => {
    res.status(201).json(store.createWorkflow(req.body || {}, actorId));
  }));
  router.patch('/workflows/:id', handle((req, res, actorId) => {
    res.status(200).json(store.updateWorkflow(req.params.id, req.body || {}, actorId));
  }));
  router.get('/workflows/:id/statuses', handle((req, res, actorId) => {
    res.status(200).json(store.listWorkflowStatuses(req.params.id, actorId));
  }));
  router.post('/workflows/:id/statuses', handle((req, res, actorId) => {
    res.status(201).json(store.addWorkflowStatus(req.params.id, req.body || {}, actorId));
  }));
  router.patch('/workflows/:id/statuses/:statusId', handle((req, res, actorId) => {
    res.status(200).json(store.updateWorkflowStatus(req.params.id, req.params.statusId, req.body || {}, actorId));
  }));
  router.delete('/workflows/:id/statuses/:statusId', handle((req, res, actorId) => {
    store.deleteWorkflowStatus(req.params.id, req.params.statusId, req.query || {}, actorId);
    res.status(204).end();
  }));

  // Task Templates
  router.get('/task-templates', handle((req, res, actorId) => {
    res.status(200).json(store.listTemplates(req.query.organization, actorId));
  }));
  router.post('/task-templates', handle((req, res, actorId) => {
    res.status(201).json(store.createTemplate(req.body || {}, actorId));
  }));
  router.patch('/task-templates/:id', handle((req, res, actorId) => {
    res.status(200).json(store.updateTemplate(req.params.id, req.body || {}, actorId));
  }));
  router.post('/task-templates/:id/duplicate', handle((req, res, actorId) => {
    res.status(201).json(store.duplicateTemplate(req.params.id, actorId));
  }));
  router.delete('/task-templates/:id', handle((req, res, actorId) => {
    store.deleteTemplate(req.params.id, actorId);
    res.status(204).end();
  }));
  router.post('/task-templates/:id/create-task', handle((req, res, actorId) => {
    res.status(201).json(store.createTaskFromTemplate(req.params.id, req.body || {}, actorId));
  }));

  // Automation Rules
  router.get('/automation-rules', handle((req, res, actorId) => {
    res.status(200).json(store.listAutomationRules(req.query.organization, actorId));
  }));
  router.post('/automation-rules', handle((req, res, actorId) => {
    res.status(201).json(store.createAutomationRule(req.body || {}, actorId));
  }));
  router.patch('/automation-rules/:id', handle((req, res, actorId) => {
    res.status(200).json(store.updateAutomationRule(req.params.id, req.body || {}, actorId));
  }));
  router.post('/automation-rules/:id/toggle', handle((req, res, actorId) => {
    res.status(200).json(store.toggleAutomationRule(req.params.id, actorId));
  }));
  router.delete('/automation-rules/:id', handle((req, res, actorId) => {
    store.deleteAutomationRule(req.params.id, actorId);
    res.status(204).end();
  }));
  router.get('/automation-rules/:id/executions', handle((req, res, actorId) => {
    res.status(200).json(store.listAutomationExecutions(req.params.id, actorId));
  }));

  app.use('/api', router);
}
