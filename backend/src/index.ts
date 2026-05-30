/**
 * Server entry point.
 *
 * Boot sequence: validate config -> run migrations -> start HTTP server ->
 * start the poll scheduler. Handles graceful shutdown on SIGINT/SIGTERM.
 */
import { createApp } from './app';
import { config } from './config/env';
import { runMigrations } from './db/migrate';
import { closePool } from './db/pool';
import { PollScheduler } from './scheduler/PollScheduler';
import { logger } from './utils/logger';

async function main(): Promise<void> {
  logger.info({ env: config.env }, 'Starting Anime Tracker backend');

  // Ensure schema is current before serving traffic.
  await runMigrations();

  const scheduler = new PollScheduler();
  const app = createApp(scheduler);

  const server = app.listen(config.port, () => {
    logger.info({ port: config.port }, 'HTTP server listening');
  });

  scheduler.start();

  const shutdown = (signal: string) => {
    logger.info({ signal }, 'Shutting down');
    scheduler.stop();
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
    // Force-exit if cleanup hangs.
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('unhandledRejection', (reason) => {
    logger.error({ reason }, 'Unhandled promise rejection');
  });
}

main().catch((err) => {
  logger.error({ err }, 'Fatal error during startup');
  process.exit(1);
});
