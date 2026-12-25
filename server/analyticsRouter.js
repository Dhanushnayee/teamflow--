import express from 'express';

import { ApiError, assertPermission } from './organizationsStore.js';
import {
  assertRequestOrgAccess,
  resolveRequestActorId,
  resolveRequestRole,
} from './requestAuth.js';

const MIME_MAP = {
  csv: 'text/csv; charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
};

function getActorId(req) {
  return resolveRequestActorId(req, { fallback: null });
}

function requireUserPermission(permission) {
  return (req, res, next) => {
    try {
      assertPermission(resolveRequestRole(req), permission);
      if (req.query?.organization) assertRequestOrgAccess(req, req.query.organization);
      if (req.body?.organization) assertRequestOrgAccess(req, req.body.organization);
      return next();
    } catch (err) {
      return handleError(res, err);
    }
  };
}

function handleError(res, err) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({
      status: 'error',
      message: err.message,
      errors: err.errors || undefined,
    });
  }
  console.error('Analytics API error:', err);
  return res.status(500).json({
    status: 'error',
    message: err?.message || 'Unexpected analytics error.',
  });
}

export function createAnalyticsRouter(analyticsStore) {
  const router = express.Router();
  router.use(requireUserPermission('analytics.view'));

  router.get('/overview', (req, res) => {
    try {
      res.json(analyticsStore.getOverview(req.query, getActorId(req)));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/projects', (req, res) => {
    try {
      res.json(analyticsStore.getProjectAnalytics(req.query, getActorId(req)));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/projects/progress', (req, res) => {
    try {
      const data = analyticsStore.getProjectAnalytics(req.query, getActorId(req));
      res.json({ projects: data.projects, formulas: data.formulas });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/projects/status', (req, res) => {
    try {
      const data = analyticsStore.getProjectAnalytics(req.query, getActorId(req));
      res.json({
        status_distribution: data.status_distribution,
        priority_distribution: data.priority_distribution,
        deadline_performance: data.deadline_performance,
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/projects/trends', (req, res) => {
    try {
      const data = analyticsStore.getProjectAnalytics(req.query, getActorId(req));
      res.json({ completion_trends: data.completion_trends });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/tasks', (req, res) => {
    try {
      res.json(analyticsStore.getTaskAnalytics(req.query, getActorId(req)));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/tasks/status', (req, res) => {
    try {
      const data = analyticsStore.getTaskAnalytics(req.query, getActorId(req));
      res.json({ status_distribution: data.status_distribution });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/tasks/priority', (req, res) => {
    try {
      const data = analyticsStore.getTaskAnalytics(req.query, getActorId(req));
      res.json({ priority_distribution: data.priority_distribution });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/tasks/completion-trends', (req, res) => {
    try {
      const data = analyticsStore.getTaskAnalytics(req.query, getActorId(req));
      res.json({ granularity: data.granularity, trends: data.completion_trends });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/tasks/overdue', (req, res) => {
    try {
      const data = analyticsStore.getTaskAnalytics(req.query, getActorId(req));
      res.json({ count: data.overdue_tasks.length, results: data.overdue_tasks });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/teams', (req, res) => {
    try {
      res.json(analyticsStore.getTeamAnalytics(req.query, getActorId(req)));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/teams/performance', (req, res) => {
    try {
      res.json(analyticsStore.getTeamAnalytics(req.query, getActorId(req)));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/teams/workload', (req, res) => {
    try {
      res.json(analyticsStore.getTeamAnalytics(req.query, getActorId(req)));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/employees', (req, res) => {
    try {
      res.json(analyticsStore.getEmployeeAnalytics(req.query, getActorId(req)));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/employees/workload', (req, res) => {
    try {
      res.json(analyticsStore.getEmployeeAnalytics(req.query, getActorId(req)));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/employees/:id', (req, res) => {
    try {
      const data = analyticsStore.getEmployeeAnalytics(
        req.query,
        getActorId(req),
        req.params.id
      );
      if (!data.employees.length) {
        throw new ApiError(404, 'Employee not found in this organization.');
      }
      res.json({
        employee: data.employees[0],
        thresholds: data.thresholds,
        formulas: data.formulas,
      });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/time-tracking', (req, res) => {
    try {
      res.json(analyticsStore.getTimeAndDeadlineAnalytics(req.query, getActorId(req)));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/deadlines', (req, res) => {
    try {
      res.json(analyticsStore.getTimeAndDeadlineAnalytics(req.query, getActorId(req)));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/activity', (req, res) => {
    try {
      res.json(analyticsStore.getActivityAnalytics(req.query, getActorId(req)));
    } catch (err) {
      handleError(res, err);
    }
  });

  return router;
}

export function createReportsRouter(analyticsStore) {
  const router = express.Router();
  router.use(requireUserPermission('reports.view'));

  router.get('/', (req, res) => {
    try {
      res.json(analyticsStore.listReports(req.query, getActorId(req)));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/generate', async (req, res) => {
    try {
      const report = await analyticsStore.generateReport(req.body, getActorId(req));
      res.status(201).json(report);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/:id', (req, res) => {
    try {
      res.json(analyticsStore.getReport(req.params.id, getActorId(req)));
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/:id/download', (req, res) => {
    try {
      const { report, absPath } = analyticsStore.getReportForDownload(
        req.params.id,
        getActorId(req)
      );
      res.setHeader(
        'Content-Type',
        MIME_MAP[report.export_format] || 'application/octet-stream'
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${report.report_type}_${report.id}.${report.export_format}"`
      );
      res.sendFile(absPath);
    } catch (err) {
      handleError(res, err);
    }
  });

  return router;
}
