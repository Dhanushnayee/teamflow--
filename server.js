import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createOrganizationsStore } from './server/organizationsStore.js';
import { createOrganizationsRouter } from './server/organizationsRouter.js';
import { createTeamsStore } from './server/teamsStore.js';
import { createTeamsRouter } from './server/teamsRouter.js';
import { createProjectsStore } from './server/projectsStore.js';
import { createMilestonesRouter, createProjectsRouter } from './server/projectsRouter.js';
import { createTasksStore } from './server/tasksStore.js';
import { createTasksRouter } from './server/tasksRouter.js';
import { createChatStore } from './server/chatStore.js';
import { createChatRouter } from './server/chatRouter.js';
import { createChatWebSocketHub } from './server/chatWs.js';
import { createCalendarStore } from './server/calendarStore.js';
import { createCalendarRouter, createMeetingsRouter } from './server/calendarRouter.js';
import { createNotificationsStore } from './server/notificationsStore.js';
import { createNotificationsRouter, createActivityRouter } from './server/notificationsRouter.js';
import { createNotificationsWebSocketHub } from './server/notificationsWs.js';
import { createAnalyticsStore } from './server/analyticsStore.js';
import { createAnalyticsRouter, createReportsRouter } from './server/analyticsRouter.js';
import { createSearchStore } from './server/searchStore.js';
import { createSearchRouter } from './server/searchRouter.js';
import { createPreferencesStore } from './server/preferencesStore.js';
import {
  createPreferencesRouter,
  createProfileRouter,
  mountOrganizationSettingsRoutes,
} from './server/preferencesRouter.js';
import { createTaskAutomationStore } from './server/taskAutomationStore.js';
import { mountTaskAutomationRoutes } from './server/taskAutomationRouter.js';
import { createFilesStore } from './server/filesStore.js';
import { mountFilesRoutes } from './server/filesRouter.js';
import { createMeetingIntelligenceStore } from './server/meetingIntelligenceStore.js';
import { mountMeetingIntelligenceRoutes } from './server/meetingIntelligenceRouter.js';
import { createMeetingsWebSocketHub } from './server/meetingsWs.js';
import { createAiAssistantStore } from './server/aiAssistantStore.js';
import { mountAiAssistantRoutes } from './server/aiAssistantRouter.js';
import { createIntegrationsStore } from './server/integrationsStore.js';
import { mountIntegrationsRoutes } from './server/integrationsRouter.js';
import { createAuthStore } from './server/authStore.js';
import { createAuthMiddleware, mountAuthRoutes } from './server/authRouter.js';
import { createWhiteboardStore } from './server/whiteboardStore.js';
import { createWhiteboardRouter } from './server/whiteboardRouter.js';
import { createWhiteboardWebSocketHub } from './server/whiteboardWs.js';
import {
  buildAllowedOrigins,
  buildReadinessPayload,
  createRateLimiter,
  createRequestLoggerMiddleware,
  createSafeErrorHandler,
  createSecurityHeadersMiddleware,
  logJson,
} from './server/productionMiddleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProduction = process.env.NODE_ENV === 'production';
const port = Number(process.env.PORT || 3000);
const host = '0.0.0.0';

const allowedOrigins = buildAllowedOrigins();

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(createSecurityHeadersMiddleware({ isProduction }));
  app.use(createRequestLoggerMiddleware({ isProduction }));
  app.use('/api', createRateLimiter());
  app.use((req, res, next) => {
    const isRawWebhookRoute =
      req.method === 'POST' &&
      /^\/api\/integrations\/webhooks\/(github|slack)\/?$/.test(req.path);
    if (isRawWebhookRoute) {
      return next();
    }
    const isImageUploadRoute =
      req.method === 'POST' &&
      (req.path === '/api/profile/me/avatar' ||
        req.path === '/api/profile/me/avatar/' ||
        /^\/api\/organizations\/[^/]+\/logo\/?$/.test(req.path));
    const isMultipartFileUpload =
      req.method === 'POST' &&
      (req.path === '/api/files' ||
        req.path === '/api/files/' ||
        /^\/api\/files\/[^/]+\/versions\/?$/.test(req.path));
    if (isMultipartFileUpload) {
      return next();
    }
    if (isImageUploadRoute) {
      const ct = String(req.headers['content-type'] || '').toLowerCase();
      if (ct.includes('multipart/form-data')) {
        return next();
      }
      return express.json({ limit: '5mb' })(req, res, next);
    }
    if (/^\/api\/whiteboards\/\d+\/assets\/?$/.test(req.path)) {
      return express.json({ limit: '8mb' })(req, res, next);
    }
    return express.json({ limit: '1mb' })(req, res, next);
  });

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With, X-TeamFlow-Role, X-TeamFlow-Actor-Id'
      );
    }
    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }
    next();
  });

  // Match Django DRF Phase 1 contract: GET /api/health/
  app.get(['/api/health', '/api/health/'], (_req, res) => {
    res.status(200).json({
      status: 'success',
      message: 'TeamFlow API is running',
    });
  });

  app.get(['/api/health/live', '/api/health/live/'], (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'teamflow-api',
      uptime_seconds: Math.floor(process.uptime()),
    });
  });

  app.get(['/api/health/ready', '/api/health/ready/'], (_req, res) => {
    const payload = buildReadinessPayload({ storesReady: true, isProduction });
    res.status(payload.status === 'ready' ? 200 : 503).json(payload);
  });

  // Phase 4 Organization, Phase 5 Team, Phase 6 Project, Phase 7 Task, and Phase 8 Chat APIs
  const httpServer = http.createServer(app);
  const organizationsStore = createOrganizationsStore();
  const authStore = createAuthStore(organizationsStore);
  app.use('/api', createAuthMiddleware(authStore));
  // Strict authentication gate in production (dev identity headers are forbidden when NODE_ENV=production)
  app.use('/api', (req, res, next) => {
    if (!isProduction) return next();
    const p = req.path || '/';
    const isPublic =
      p === '/health' ||
      p === '/health/' ||
      p.startsWith('/health/') ||
      p.startsWith('/auth/') ||
      /^\/integrations\/webhooks\/(github|slack)\/?$/.test(p) ||
      /^\/integrations\/[^/]+\/oauth\/callback\/?$/.test(p);
    if (isPublic) return next();
    if (!req.user) {
      return res.status(401).json({
        status: 'error',
        message: 'Authentication required. Please sign in to continue.',
      });
    }
    return next();
  });
  mountAuthRoutes(app, authStore, { allowedOrigins });
  const teamsStore = createTeamsStore(organizationsStore);
  const projectsStore = createProjectsStore(organizationsStore, teamsStore);
  const tasksStore = createTasksStore(organizationsStore, teamsStore, projectsStore);
  const chatStore = createChatStore(organizationsStore, teamsStore, projectsStore);
  const chatWsHub = createChatWebSocketHub(httpServer, chatStore, authStore);
  const calendarStore = createCalendarStore(organizationsStore, teamsStore, projectsStore, tasksStore);
  const notificationsStore = createNotificationsStore(
    organizationsStore,
    teamsStore,
    projectsStore,
    tasksStore,
    calendarStore
  );
  createNotificationsWebSocketHub(httpServer, notificationsStore, authStore);

  const analyticsStore = createAnalyticsStore(
    organizationsStore,
    teamsStore,
    projectsStore,
    tasksStore,
    calendarStore,
    notificationsStore
  );
  const searchStore = createSearchStore(
    organizationsStore,
    teamsStore,
    projectsStore,
    tasksStore,
    chatStore,
    calendarStore,
    notificationsStore
  );
  const preferencesStore = createPreferencesStore(
    organizationsStore,
    teamsStore,
    projectsStore,
    tasksStore,
    notificationsStore
  );
  const taskAutomationStore = createTaskAutomationStore(
    organizationsStore,
    teamsStore,
    projectsStore,
    tasksStore,
    notificationsStore
  );
  const filesStore = createFilesStore(
    organizationsStore,
    teamsStore,
    projectsStore,
    tasksStore,
    notificationsStore
  );
  const meetingsWsHub = createMeetingsWebSocketHub(
    httpServer,
    calendarStore,
    organizationsStore,
    authStore
  );
  const meetingIntelligenceStore = createMeetingIntelligenceStore(
    organizationsStore,
    teamsStore,
    projectsStore,
    tasksStore,
    calendarStore,
    notificationsStore,
    filesStore
  );
  meetingIntelligenceStore.setWsHub(meetingsWsHub);
  const aiAssistantStore = createAiAssistantStore(
    organizationsStore,
    teamsStore,
    projectsStore,
    tasksStore,
    calendarStore,
    meetingIntelligenceStore,
    searchStore,
    filesStore
  );
  const integrationsStore = createIntegrationsStore(
    organizationsStore,
    projectsStore,
    tasksStore,
    calendarStore,
    notificationsStore,
    filesStore
  );
  taskAutomationStore.setIntegrationsHook((action, ctx) =>
    integrationsStore.executeAutomationAction(action, ctx)
  );

  // Mount Phase 13, 14, 15, 16, 17 & 18 routes before generic routers
  mountOrganizationSettingsRoutes(app, preferencesStore);
  mountTaskAutomationRoutes(app, taskAutomationStore);
  mountFilesRoutes(app, filesStore);
  mountMeetingIntelligenceRoutes(app, meetingIntelligenceStore);
  mountAiAssistantRoutes(app, aiAssistantStore);
  mountIntegrationsRoutes(app, integrationsStore);
  app.use('/api/profile', createProfileRouter(preferencesStore));
  app.use('/api/preferences', createPreferencesRouter(preferencesStore));

  app.use('/api/organizations', createOrganizationsRouter(organizationsStore));
  app.use('/api/teams', createTeamsRouter(teamsStore));
  app.use('/api/projects', createProjectsRouter(projectsStore));
  app.use('/api/milestones', createMilestonesRouter(projectsStore));
  app.use('/api/tasks', createTasksRouter(tasksStore));
  app.use('/api/chat', createChatRouter(chatStore, chatWsHub));
  app.use('/api/calendar', createCalendarRouter(calendarStore));
  app.use('/api/meetings', createMeetingsRouter(calendarStore));
  app.use('/api/notifications', createNotificationsRouter(notificationsStore));
  app.use('/api/activity', createActivityRouter(notificationsStore));
  app.use('/api/analytics', createAnalyticsRouter(analyticsStore));
  app.use('/api/reports', createReportsRouter(analyticsStore));
  app.use('/api/search', createSearchRouter(searchStore));

  const whiteboardStore = createWhiteboardStore(organizationsStore, teamsStore, projectsStore);
  const whiteboardWsHub = createWhiteboardWebSocketHub(httpServer, whiteboardStore, authStore);
  app.use('/api/whiteboards', createWhiteboardRouter(whiteboardStore, whiteboardWsHub));

  // Handle unknown /api/* routes cleanly with JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({
      status: 'error',
      message: 'API endpoint not found',
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      '/assets',
      express.static(path.resolve(distDir, 'assets'), {
        maxAge: '1y',
        immutable: true,
        fallthrough: true,
      })
    );
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '1h',
      })
    );

    app.use((_req, res) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.setHeader('Cache-Control', 'no-cache');
        res.sendFile(indexFile);
      } else {
        res.status(503).send('Application build not found. Run npm run build first.');
      }
    });
  }

  app.use(createSafeErrorHandler({ isProduction }));

  if (isProduction && !String(process.env.INTEGRATION_ENCRYPTION_KEY || '').trim()) {
    logJson('warn', 'INTEGRATION_ENCRYPTION_KEY is not set; using ephemeral in-memory key.');
  }

  httpServer.listen(port, host, () => {
    logJson('info', 'teamflow_server_started', {
      port,
      environment: isProduction ? 'production' : process.env.NODE_ENV || 'development',
    });
  });

  const shutdown = (signal) => {
    logJson('info', 'teamflow_server_shutdown_requested', { signal });
    httpServer.close(() => {
      logJson('info', 'teamflow_server_stopped', { signal });
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  logJson('error', 'teamflow_server_start_failed', { error: String(err?.message || err) });
  process.exit(1);
});
