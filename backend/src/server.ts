import { env } from './config/env';
import { createDbClient, runMigrations } from './db/client';
import { seedDatabase } from './db/seed';
import { createApp } from './app';
import { logEvent } from './utils/logger';

async function bootstrap() {
  const db = createDbClient();
  await runMigrations(db);
  await seedDatabase(db);

  const { app, jobQueue } = createApp(db);

  const workerInterval = setInterval(() => {
    jobQueue.processPendingBatch(10).catch((err) => {
      logEvent('error', 'worker_tick_error', {
        message: err instanceof Error ? err.message : 'Unknown worker error',
      });
    });
  }, 5000);

  const server = app.listen(env.PORT, () => {
    logEvent('info', 'backend_started', {
      port: env.PORT,
      dbMode: db.mode,
      aiProvider: env.AI_PROVIDER,
      aiEnabled: env.AI_ENABLED,
    });
    console.log(
      `WorkSphere Backend API running on http://localhost:${env.PORT} (db=${db.mode}, docs=http://localhost:${env.PORT}/api/docs)`,
    );
  });

  const shutdown = async (signal: string) => {
    logEvent('info', 'shutdown_initiated', { signal });
    clearInterval(workerInterval);
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('Failed to start WorkSphere backend:', err);
  process.exit(1);
});
