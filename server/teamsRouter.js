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

export function createTeamsRouter(teamsStore) {
  const router = express.Router();

  const handle = (permission, fn) => (req, res) => {
    try {
      const role = req.user ? req.user.role : resolveRoleFromHeader(req.headers['x-teamflow-role']);
      assertPermission(role, permission);
      if (req.query?.organization) assertUserOrgAccess(req, req.query.organization);
      if (req.body?.organization) assertUserOrgAccess(req, req.body.organization);
      if (req.params?.id) {
        const existing = teamsStore.getTeam(req.params.id);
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
        message: 'Unexpected server error while processing team request.',
      });
    }
  };

  router.get(
    '/overview',
    handle('team.view', (req, res) => {
      res.status(200).json(teamsStore.getOverview(req.query.organization));
    })
  );

  router.get(
    '/memberships',
    handle('team.view', (req, res) => {
      res.status(200).json(
        teamsStore.listAllOrganizationMemberships(req.query.organization, {
          search: req.query.search,
          teamId: req.query.team,
        })
      );
    })
  );

  router.get(
    '/',
    handle('team.view', (req, res) => {
      res.status(200).json(
        teamsStore.listTeams({
          organization: req.query.organization,
          search: req.query.search,
          department: req.query.department,
          status: req.query.status,
          sort: req.query.sort,
          page: req.query.page,
          pageSize: req.query.page_size,
        })
      );
    })
  );

  router.post(
    '/',
    handle('team.create', (req, res) => {
      const created = teamsStore.createTeam(req.body || {});
      res.status(201).json(created);
    })
  );

  router.get(
    '/:id',
    handle('team.view', (req, res) => {
      res.status(200).json(teamsStore.getTeam(req.params.id));
    })
  );

  router.put(
    '/:id',
    handle('team.update', (req, res) => {
      res.status(200).json(
        teamsStore.updateTeam(req.params.id, req.body || {}, { partial: false })
      );
    })
  );

  router.patch(
    '/:id',
    handle('team.update', (req, res) => {
      res.status(200).json(
        teamsStore.updateTeam(req.params.id, req.body || {}, { partial: true })
      );
    })
  );

  router.delete(
    '/:id',
    handle('team.delete', (req, res) => {
      teamsStore.deleteTeam(req.params.id);
      res.status(204).end();
    })
  );

  router.get(
    '/:id/members',
    handle('team.view', (req, res) => {
      res.status(200).json(
        teamsStore.listMembers(req.params.id, { search: req.query.search })
      );
    })
  );

  router.post(
    '/:id/members',
    handle('team.member_manage', (req, res) => {
      const member = teamsStore.addMember(req.params.id, req.body || {});
      res.status(201).json(member);
    })
  );

  router.patch(
    '/:id/members/:memberId',
    handle('team.member_manage', (req, res) => {
      const updated = teamsStore.updateMember(
        req.params.id,
        req.params.memberId,
        req.body || {}
      );
      res.status(200).json(updated);
    })
  );

  router.delete(
    '/:id/members/:memberId',
    handle('team.member_manage', (req, res) => {
      teamsStore.removeMember(req.params.id, req.params.memberId);
      res.status(204).end();
    })
  );

  router.patch(
    '/:id/leader',
    handle('team.update', (req, res) => {
      const updated = teamsStore.assignLeader(req.params.id, req.body?.leader ?? null);
      res.status(200).json(updated);
    })
  );

  router.get(
    '/:id/statistics',
    handle('team.view', (req, res) => {
      res.status(200).json(teamsStore.getStatistics(req.params.id));
    })
  );

  router.get(
    '/:id/workload',
    handle('team.view', (req, res) => {
      res.status(200).json(teamsStore.getWorkload(req.params.id));
    })
  );

  return router;
}
