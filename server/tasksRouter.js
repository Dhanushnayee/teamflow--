import express from 'express';
import {
  ApiError,
  assertPermission,
  resolveRoleFromHeader,
} from './organizationsStore.js';

function resolveActorId(req) {
  const raw = req.headers['x-teamflow-actor-id'] || req.query.actor_id;
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? num : 1;
}

function assertUserOrgAccess(req, targetOrgId) {
  if (!req.user || req.user.is_super_admin || targetOrgId == null || targetOrgId === '') return;
  const allowed = new Set();
  if (req.user.organization_id != null) allowed.add(Number(req.user.organization_id));
  for (const m of req.user.memberships || []) {
    if (m?.organization_id != null) allowed.add(Number(m.organization_id));
  }
  const numeric = Number(targetOrgId);
  if (!Number.isInteger(numeric) || !allowed.has(numeric)) {
    throw new ApiError(403, 'You do not have permission to access another organization.');
  }
}

function resolveRequestIdentity(req) {
  const role = req.user ? req.user.role : resolveRoleFromHeader(req.headers['x-teamflow-role']);
  const actorId = req.user?.membership_id
    ? Number(req.user.membership_id)
    : resolveActorId(req);
  const orgId = req.user?.organization_id
    ? Number(req.user.organization_id)
    : null;
  return { role, actorId, orgId };
}

function createHandler(permission, fn, tasksStore = null) {
  return (req, res) => {
    try {
      const { role, actorId, orgId } = resolveRequestIdentity(req);
      assertPermission(role, permission);
      if (req.query?.organization) assertUserOrgAccess(req, req.query.organization);
      if (req.body?.organization) assertUserOrgAccess(req, req.body.organization);
      let existingTask = null;
      if (tasksStore && req.params?.id) {
        existingTask = tasksStore.getTask(req.params.id);
        assertUserOrgAccess(req, existingTask.organization);
      }
      fn(req, res, { role, actorId, orgId, existingTask });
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
        message: 'Unexpected server error while processing task request.',
      });
    }
  };
}

export function createTasksRouter(tasksStore) {
  const router = express.Router();
  const largeJson = express.json({ limit: '8mb' });
  const handle = (permission, fn) => createHandler(permission, fn, tasksStore);

  router.get(
    '/statistics',
    handle('task.view', (req, res, { actorId }) => {
      res.status(200).json(
        tasksStore.getStatistics({
          organization: req.query.organization,
          assignee: req.query.assignee || actorId,
        })
      );
    })
  );

  router.get(
    '/my-tasks',
    handle('task.view', (req, res, { actorId }) => {
      res.status(200).json(
        tasksStore.getMyTasks({
          organization: req.query.organization,
          assignee: req.query.assignee || actorId,
          tab: req.query.tab || 'all',
        })
      );
    })
  );

  router.get(
    '/kanban',
    handle('task.view', (req, res) => {
      res.status(200).json(
        tasksStore.getKanbanBoard({
          organization: req.query.organization,
          project: req.query.project,
          team: req.query.team,
          assignee: req.query.assignee,
          priority: req.query.priority,
          search: req.query.search,
        })
      );
    })
  );

  router.get(
    '/calendar',
    handle('task.view', (req, res, { role, actorId, orgId }) => {
      const targetOrg = req.query.organization ? Number(req.query.organization) : orgId || 1;
      res.status(200).json(
        tasksStore.getCalendarTasks(
          {
            organization: targetOrg,
            project: req.query.project,
            team: req.query.team,
            assignee: req.query.assignee,
            status: req.query.status,
            priority: req.query.priority,
            due_date: req.query.due_date,
            search: req.query.search,
            start: req.query.start,
            end: req.query.end,
          },
          { actorId, role }
        )
      );
    })
  );

  router.get(
    '/tags',
    handle('task.view', (req, res) => {
      res.status(200).json(tasksStore.listTags(req.query.organization));
    })
  );

  router.get(
    '/',
    handle('task.view', (req, res, { role, actorId, orgId }) => {
      const targetOrg = req.query.organization ? Number(req.query.organization) : orgId;
      res.status(200).json(
        tasksStore.listTasks(
          {
            organization: targetOrg,
            project: req.query.project,
            team: req.query.team,
            assignee: req.query.assignee,
            status: req.query.status,
            priority: req.query.priority,
            due_date: req.query.due_date,
            search: req.query.search,
            sort: req.query.sort,
            page: req.query.page,
            pageSize: req.query.page_size,
          },
          { actorId, role }
        )
      );
    })
  );

  router.post(
    '/',
    handle('task.create', (req, res, { role, actorId, orgId }) => {
      const payload = req.body || {};
      const targetOrg = payload.organization ? Number(payload.organization) : orgId || 1;
      const scope = tasksStore.resolveActorScope(targetOrg, actorId, role);
      if (scope.roleTier === 'manager') {
        const teamAllowed = payload.team && scope.authorizedTeamIds?.has(Number(payload.team));
        const projAllowed =
          payload.project && scope.authorizedProjectIds?.has(Number(payload.project));
        if (!teamAllowed && !projAllowed) {
          throw new ApiError(
            403,
            'Managers can only create tasks in their authorized teams or projects.'
          );
        }
      }
      const created = tasksStore.createTask(payload, actorId);
      res.status(201).json(created);
    })
  );

  router.get(
    '/:id',
    handle('task.view', (req, res, { role, actorId, existingTask }) => {
      const scope = tasksStore.resolveActorScope(existingTask.organization, actorId, role);
      if (!tasksStore.canActorAccessTask(existingTask, scope)) {
        throw new ApiError(403, 'You do not have permission to view this task.');
      }
      res.status(200).json({
        ...existingTask,
        can_edit: tasksStore.canActorEditTask(existingTask, scope),
        can_reschedule: tasksStore.canActorEditTask(existingTask, scope),
        can_update_status: tasksStore.canActorUpdateStatus(existingTask, scope),
      });
    })
  );

  router.put(
    '/:id',
    handle('task.update', (req, res, { role, actorId, existingTask }) => {
      const scope = tasksStore.resolveActorScope(existingTask.organization, actorId, role);
      if (!tasksStore.canActorEditTask(existingTask, scope)) {
        throw new ApiError(403, 'You do not have permission to edit this task.');
      }
      res.status(200).json(
        tasksStore.updateTask(req.params.id, req.body || {}, { partial: false, actorId })
      );
    })
  );

  router.patch(
    '/:id',
    handle('task.update', (req, res, { role, actorId, existingTask }) => {
      const scope = tasksStore.resolveActorScope(existingTask.organization, actorId, role);
      const body = req.body || {};
      const keys = Object.keys(body);
      const statusOnly = keys.length > 0 && keys.every((k) => k === 'status' || k === 'position');
      if (statusOnly) {
        if (!tasksStore.canActorUpdateStatus(existingTask, scope)) {
          throw new ApiError(403, 'You do not have permission to update this task status.');
        }
      } else if (!tasksStore.canActorEditTask(existingTask, scope)) {
        throw new ApiError(403, 'You do not have permission to edit or reschedule this task.');
      }
      res.status(200).json(
        tasksStore.updateTask(req.params.id, body, { partial: true, actorId })
      );
    })
  );

  router.patch(
    '/:id/status',
    handle('task.update', (req, res, { role, actorId, existingTask }) => {
      const scope = tasksStore.resolveActorScope(existingTask.organization, actorId, role);
      if (!tasksStore.canActorUpdateStatus(existingTask, scope)) {
        throw new ApiError(403, 'You do not have permission to update this task status.');
      }
      res.status(200).json(
        tasksStore.updateTaskStatus(req.params.id, req.body || {}, actorId)
      );
    })
  );

  router.delete(
    '/:id',
    handle('task.delete', (req, res) => {
      tasksStore.deleteTask(req.params.id);
      res.status(204).end();
    })
  );

  router.get(
    '/:id/activities',
    handle('task.view', (req, res, { role, actorId, existingTask }) => {
      const scope = tasksStore.resolveActorScope(existingTask.organization, actorId, role);
      if (!tasksStore.canActorAccessTask(existingTask, scope)) {
        throw new ApiError(403, 'You do not have permission to view this task activity.');
      }
      res.status(200).json(tasksStore.listActivities(req.params.id));
    })
  );

  router.get(
    '/:id/comments',
    handle('task.view', (req, res, { role, actorId, existingTask }) => {
      const scope = tasksStore.resolveActorScope(existingTask.organization, actorId, role);
      if (!tasksStore.canActorAccessTask(existingTask, scope)) {
        throw new ApiError(403, 'You do not have permission to view this task comments.');
      }
      res.status(200).json(tasksStore.listComments(req.params.id));
    })
  );

  router.post(
    '/:id/comments',
    handle('task.comment', (req, res, { role, actorId, existingTask }) => {
      const scope = tasksStore.resolveActorScope(existingTask.organization, actorId, role);
      if (!tasksStore.canActorAccessTask(existingTask, scope)) {
        throw new ApiError(403, 'You do not have permission to comment on this task.');
      }
      const comment = tasksStore.addComment(req.params.id, {
        content: req.body?.content,
        author: req.body?.author || actorId,
      });
      res.status(201).json(comment);
    })
  );

  router.patch(
    '/:id/comments/:commentId',
    handle('task.comment', (req, res, ctx) => {
      const scope = tasksStore.resolveActorScope(ctx.existingTask.organization, ctx.actorId, ctx.role);
      if (!tasksStore.canActorAccessTask(ctx.existingTask, scope)) {
        throw new ApiError(403, 'You do not have permission to edit comments on this task.');
      }
      res.status(200).json(
        tasksStore.updateComment(req.params.id, req.params.commentId, req.body || {}, ctx)
      );
    })
  );

  router.delete(
    '/:id/comments/:commentId',
    handle('task.comment', (req, res, ctx) => {
      const scope = tasksStore.resolveActorScope(ctx.existingTask.organization, ctx.actorId, ctx.role);
      if (!tasksStore.canActorAccessTask(ctx.existingTask, scope)) {
        throw new ApiError(403, 'You do not have permission to delete comments on this task.');
      }
      tasksStore.deleteComment(req.params.id, req.params.commentId, ctx);
      res.status(204).end();
    })
  );

  router.get(
    '/:id/attachments',
    handle('task.view', (req, res, { role, actorId, existingTask }) => {
      const scope = tasksStore.resolveActorScope(existingTask.organization, actorId, role);
      if (!tasksStore.canActorAccessTask(existingTask, scope)) {
        throw new ApiError(403, 'You do not have permission to view this task attachments.');
      }
      res.status(200).json(tasksStore.listAttachments(req.params.id));
    })
  );

  router.post(
    '/:id/attachments',
    largeJson,
    handle('task.attachment', (req, res, { role, actorId, existingTask }) => {
      const scope = tasksStore.resolveActorScope(existingTask.organization, actorId, role);
      if (!tasksStore.canActorAccessTask(existingTask, scope)) {
        throw new ApiError(403, 'You do not have permission to upload attachments to this task.');
      }
      const created = tasksStore.addAttachment(req.params.id, req.body || {}, actorId);
      res.status(201).json(created);
    })
  );

  router.get(
    '/:id/attachments/:attachmentId/download',
    handle('task.view', (req, res, { role, actorId, existingTask }) => {
      const scope = tasksStore.resolveActorScope(existingTask.organization, actorId, role);
      if (!tasksStore.canActorAccessTask(existingTask, scope)) {
        throw new ApiError(403, 'You do not have permission to download this attachment.');
      }
      const { row, absPath } = tasksStore.getAttachmentForDownload(
        req.params.id,
        req.params.attachmentId
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${row.original_filename.replace(/"/g, '')}"`
      );
      res.setHeader('Content-Type', row.mime_type || 'application/octet-stream');
      res.sendFile(absPath);
    })
  );

  router.delete(
    '/:id/attachments/:attachmentId',
    handle('task.attachment', (req, res, ctx) => {
      const scope = tasksStore.resolveActorScope(ctx.existingTask.organization, ctx.actorId, ctx.role);
      if (!tasksStore.canActorAccessTask(ctx.existingTask, scope)) {
        throw new ApiError(403, 'You do not have permission to delete this attachment.');
      }
      tasksStore.deleteAttachment(req.params.id, req.params.attachmentId, ctx);
      res.status(204).end();
    })
  );

  return router;
}
