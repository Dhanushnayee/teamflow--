import express from 'express';
import {
  ApiError,
  assertPermission,
  resolveRoleFromHeader,
} from './organizationsStore.js';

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

function createHandler(permission, fn, projectsStore = null) {
  return (req, res) => {
    try {
      const role = req.user ? req.user.role : resolveRoleFromHeader(req.headers['x-teamflow-role']);
      assertPermission(role, permission);
      if (req.query?.organization) assertUserOrgAccess(req, req.query.organization);
      if (req.body?.organization) assertUserOrgAccess(req, req.body.organization);
      if (projectsStore && req.params?.id) {
        const existing = projectsStore.getProject(req.params.id);
        assertUserOrgAccess(req, existing.organization);
      }
      fn(req, res);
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
        message: 'Unexpected server error while processing project request.',
      });
    }
  };
}

export function createProjectsRouter(projectsStore) {
  const router = express.Router();
  const handle = (permission, fn) => createHandler(permission, fn, projectsStore);

  router.get(
    '/statistics',
    handle('project.view', (req, res) => {
      res.status(200).json(projectsStore.getStatistics(req.query.organization));
    })
  );

  router.get(
    '/milestones',
    handle('project.view', (req, res) => {
      res.status(200).json(projectsStore.listAllMilestones(req.query.organization));
    })
  );

  router.get(
    '/',
    handle('project.view', (req, res) => {
      res.status(200).json(
        projectsStore.listProjects({
          organization: req.query.organization,
          search: req.query.search,
          status: req.query.status,
          priority: req.query.priority,
          team: req.query.team,
          archived: req.query.archived,
          sort: req.query.sort,
          page: req.query.page,
          pageSize: req.query.page_size,
        })
      );
    })
  );

  router.post(
    '/',
    handle('project.create', (req, res) => {
      const created = projectsStore.createProject(req.body || {});
      res.status(201).json(created);
    })
  );

  router.get(
    '/:id',
    handle('project.view', (req, res) => {
      res.status(200).json(projectsStore.getProject(req.params.id));
    })
  );

  router.put(
    '/:id',
    handle('project.update', (req, res) => {
      res.status(200).json(
        projectsStore.updateProject(req.params.id, req.body || {}, { partial: false })
      );
    })
  );

  router.patch(
    '/:id',
    handle('project.update', (req, res) => {
      res.status(200).json(
        projectsStore.updateProject(req.params.id, req.body || {}, { partial: true })
      );
    })
  );

  router.delete(
    '/:id',
    handle('project.delete', (req, res) => {
      projectsStore.deleteProject(req.params.id);
      res.status(204).end();
    })
  );

  router.get(
    '/:id/members',
    handle('project.view', (req, res) => {
      res.status(200).json(
        projectsStore.listMembers(req.params.id, { search: req.query.search })
      );
    })
  );

  router.post(
    '/:id/members',
    handle('project.member_manage', (req, res) => {
      const member = projectsStore.addMember(req.params.id, req.body || {});
      res.status(201).json(member);
    })
  );

  router.patch(
    '/:id/members/:memberId',
    handle('project.member_manage', (req, res) => {
      const updated = projectsStore.updateMember(
        req.params.id,
        req.params.memberId,
        req.body || {}
      );
      res.status(200).json(updated);
    })
  );

  router.delete(
    '/:id/members/:memberId',
    handle('project.member_manage', (req, res) => {
      projectsStore.removeMember(req.params.id, req.params.memberId);
      res.status(204).end();
    })
  );

  router.get(
    '/:id/milestones',
    handle('project.view', (req, res) => {
      res.status(200).json(projectsStore.listMilestones(req.params.id));
    })
  );

  router.post(
    '/:id/milestones',
    handle('project.update', (req, res) => {
      const milestone = projectsStore.createMilestone(req.params.id, req.body || {});
      res.status(201).json(milestone);
    })
  );

  router.get(
    '/:id/activities',
    handle('project.view', (req, res) => {
      res.status(200).json(projectsStore.getActivities(req.params.id));
    })
  );

  router.get(
    '/:id/progress',
    handle('project.view', (req, res) => {
      res.status(200).json(projectsStore.getProgress(req.params.id));
    })
  );

  return router;
}

export function createMilestonesRouter(projectsStore) {
  const router = express.Router();

  router.patch(
    '/:id',
    createHandler('project.update', (req, res) => {
      res.status(200).json(projectsStore.updateMilestone(req.params.id, req.body || {}));
    })
  );

  router.delete(
    '/:id',
    createHandler('project.update', (req, res) => {
      projectsStore.deleteMilestone(req.params.id);
      res.status(204).end();
    })
  );

  return router;
}
