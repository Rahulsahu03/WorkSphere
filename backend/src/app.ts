import cors from 'cors';
import express, { type Express } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import type { DbClient } from './db/client';
import { ResilientJobQueue } from './jobs/job-queue';
import { errorHandler, notFoundHandler } from './middleware/error-handler';
import { requestContextMiddleware } from './middleware/request-context';
import { createActivityRouter } from './modules/activity/activity.routes';
import { createAiRouter } from './modules/ai/ai.routes';
import { createAnalyticsRouter } from './modules/analytics/analytics.routes';
import { createAuditRouter } from './modules/audit/audit.routes';
import { createAuthRouter } from './modules/auth/auth.routes';
import { createHealthRouter } from './modules/health/health.routes';
import { createNotificationsRouter } from './modules/notifications/notifications.routes';
import { createOrganizationsRouter } from './modules/organizations/organizations.routes';
import { createProjectsRouter } from './modules/projects/projects.routes';
import { createTasksRouter } from './modules/tasks/tasks.routes';
import { createWebhooksRouter } from './modules/webhooks/webhooks.routes';
import { WorkflowEngine, type WorkflowTriggerPayload } from './modules/workflows/workflow.engine';
import { createWorkflowsRouter } from './modules/workflows/workflows.routes';
import { openApiDocument } from './openapi';
import { logEvent } from './utils/logger';

export interface WorkSphereBackendApp {
  app: Express;
  db: DbClient;
  jobQueue: ResilientJobQueue;
}

export function createApp(db: DbClient): WorkSphereBackendApp {
  const app = express();
  const metricsCounter = { requests: 0, aiRequests: 0 };

  const jobQueue = new ResilientJobQueue(db);
  const workflowEngine = new WorkflowEngine(db);

  // Register background job handlers
  jobQueue.registerHandler('workflow.evaluate', async (payload, organizationId) => {
    await workflowEngine.executeForEvent({
      ...(payload as unknown as Omit<WorkflowTriggerPayload, 'organizationId'>),
      organizationId,
    });
  });

  jobQueue.registerHandler('email.invitation', async (payload, organizationId) => {
    logEvent('info', 'sandbox_email_dispatched', {
      organizationId,
      inviteId: payload.inviteId,
      role: payload.role,
    });
  });

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()),
      credentials: true,
    }),
  );
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf8');
      },
    }),
  );
  app.use(requestContextMiddleware);
  app.use((_req, _res, next) => {
    metricsCounter.requests += 1;
    next();
  });

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: env.NODE_ENV === 'test' ? 1000 : 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests. Please wait a minute and retry.',
      },
    },
  });

  app.use(createHealthRouter(db, metricsCounter));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument));
  app.get('/api/openapi.json', (_req, res) => {
    res.json(openApiDocument);
  });

  const v1 = express.Router();
  v1.use(apiLimiter);
  v1.use('/auth', createAuthRouter(db));
  v1.use('/webhooks', createWebhooksRouter(db));
  v1.use(createOrganizationsRouter(db, jobQueue));
  v1.use(createProjectsRouter(db));
  v1.use(createTasksRouter(db, jobQueue));
  v1.use(createWorkflowsRouter(db, jobQueue));
  v1.use(createNotificationsRouter(db));
  v1.use(createActivityRouter(db));
  v1.use(createAuditRouter(db));
  v1.use(createAnalyticsRouter(db));
  v1.use(createAiRouter(db, metricsCounter));

  app.use('/api/v1', v1);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return { app, db, jobQueue };
}
