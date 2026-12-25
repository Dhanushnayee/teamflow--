import express from 'express';
import {
  ApiError,
  assertPermission,
  createOrganizationsStore,
  resolveRoleFromHeader,
} from './organizationsStore.js';

function userAllowedOrgIds(req) {
  if (!req.user || req.user.is_super_admin) return null;
  const ids = new Set();
  if (req.user.organization_id != null) ids.add(Number(req.user.organization_id));
  for (const m of req.user.memberships || []) {
    if (m?.organization_id != null) ids.add(Number(m.organization_id));
  }
  return ids;
}

function assertUserOrgAccess(req, targetOrgId) {
  const allowed = userAllowedOrgIds(req);
  if (!allowed) return;
  const numeric = Number(targetOrgId);
  if (!Number.isInteger(numeric) || !allowed.has(numeric)) {
    throw new ApiError(403, 'You do not have permission to access another organization.');
  }
}

export function createOrganizationsRouter(store = createOrganizationsStore()) {
  const router = express.Router();

  const handle = (permission, fn) => (req, res) => {
    try {
      const role = req.user ? req.user.role : resolveRoleFromHeader(req.headers['x-teamflow-role']);
      assertPermission(role, permission);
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
        message: 'Unexpected server error while processing organization request.',
      });
    }
  };

  router.get(
    '/',
    handle('organization.view', (req, res) => {
      const data = store.listOrganizations({ search: req.query.search });
      const allowed = userAllowedOrgIds(req);
      if (allowed) {
        const filtered = (data.results || []).filter((org) => allowed.has(Number(org.id)));
        return res.status(200).json({ ...data, count: filtered.length, results: filtered });
      }
      res.status(200).json(data);
    })
  );

  router.post(
    '/',
    handle('organization.create', (req, res) => {
      if (req.user?.is_demo) {
        throw new ApiError(403, 'Demo accounts cannot create new organizations.');
      }
      const org = store.createOrganization(req.body || {});
      res.status(201).json(org);
    })
  );

  router.get(
    '/:id',
    handle('organization.view', (req, res) => {
      assertUserOrgAccess(req, req.params.id);
      res.status(200).json(store.getOrganization(req.params.id));
    })
  );

  router.put(
    '/:id',
    handle('organization.update', (req, res) => {
      assertUserOrgAccess(req, req.params.id);
      res.status(200).json(
        store.updateOrganization(req.params.id, req.body || {}, { partial: false })
      );
    })
  );

  router.patch(
    '/:id',
    handle('organization.update', (req, res) => {
      assertUserOrgAccess(req, req.params.id);
      res.status(200).json(
        store.updateOrganization(req.params.id, req.body || {}, { partial: true })
      );
    })
  );

  router.delete(
    '/:id',
    handle('organization.delete', (req, res) => {
      if (req.user?.is_demo) {
        throw new ApiError(403, 'Demo accounts cannot delete organizations.');
      }
      assertUserOrgAccess(req, req.params.id);
      store.deleteOrganization(req.params.id);
      res.status(204).end();
    })
  );

  router.get(
    '/:id/employees',
    handle('employee.view', (req, res) => {
      assertUserOrgAccess(req, req.params.id);
      const data = store.listEmployees(req.params.id, {
        search: req.query.search,
        department: req.query.department,
        role: req.query.role,
        sort: req.query.sort,
        page: req.query.page,
        pageSize: req.query.page_size,
      });
      res.status(200).json(data);
    })
  );

  router.post(
    '/:id/employees',
    handle('employee.manage', (req, res) => {
      assertUserOrgAccess(req, req.params.id);
      const emp = store.createEmployee(req.params.id, req.body || {});
      res.status(201).json(emp);
    })
  );

  router.get(
    '/:id/employees/:employeeId',
    handle('employee.view', (req, res) => {
      assertUserOrgAccess(req, req.params.id);
      res.status(200).json(store.getEmployee(req.params.id, req.params.employeeId));
    })
  );

  router.patch(
    '/:id/employees/:employeeId',
    handle('employee.manage', (req, res) => {
      assertUserOrgAccess(req, req.params.id);
      res.status(200).json(
        store.updateEmployee(req.params.id, req.params.employeeId, req.body || {})
      );
    })
  );

  router.delete(
    '/:id/employees/:employeeId',
    handle('employee.delete', (req, res) => {
      assertUserOrgAccess(req, req.params.id);
      store.deleteEmployee(req.params.id, req.params.employeeId);
      res.status(204).end();
    })
  );

  router.get(
    '/:id/statistics',
    handle('statistics.view', (req, res) => {
      assertUserOrgAccess(req, req.params.id);
      res.status(200).json(store.getStatistics(req.params.id));
    })
  );

  return router;
}
