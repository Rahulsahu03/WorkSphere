import { Router } from 'express';
import { env } from '../../config/env';
import type { DbClient } from '../../db/client';

export function createHealthRouter(db: DbClient, metricsCounter: { requests: number; aiRequests: number }) {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'worksphere-backend',
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/ready', async (_req, res) => {
    const dbReady = await db.ping();
    let analyticsReachable = false;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 800);
      const r = await fetch(`${env.ANALYTICS_SERVICE_URL}/health`, { signal: controller.signal });
      clearTimeout(timer);
      analyticsReachable = r.ok;
    } catch {
      analyticsReachable = false;
    }

    res.status(dbReady ? 200 : 503).json({
      status: dbReady ? 'ready' : 'not_ready',
      dbMode: db.mode,
      checks: {
        database: dbReady ? 'up' : 'down',
        analyticsService: analyticsReachable ? 'up' : 'optional_offline',
        redisConfigured: Boolean(env.REDIS_URL),
      },
    });
  });

  router.get('/metrics', (_req, res) => {
    res.json({
      uptimeSeconds: Math.round(process.uptime()),
      totalRequests: metricsCounter.requests,
      totalAiRequests: metricsCounter.aiRequests,
      aiEnabled: env.AI_ENABLED,
      aiProvider: env.AI_PROVIDER,
    });
  });

  return router;
}
