/**
 * Cron-based scheduler for the change-detection poll.
 *
 * Runs the notification pipeline on a configurable cron (default every 30 min).
 * Guards against overlapping runs, retries transient failures with backoff, and
 * logs structured results for observability.
 */
import cron, { ScheduledTask } from 'node-cron';
import { config } from '../config/env';
import { NotificationPipeline } from '../services/NotificationPipeline';
import { logger } from '../utils/logger';
import { withRetry } from '../utils/retry';

const log = logger.child({ module: 'scheduler' });

export class PollScheduler {
  private task: ScheduledTask | null = null;
  private running = false;
  private lastRunAt: Date | null = null;
  private lastError: string | null = null;

  constructor(private readonly pipeline = new NotificationPipeline()) {}

  /** Execute one poll cycle with retry + overlap protection. */
  async runOnce(): Promise<void> {
    if (this.running) {
      log.warn('Poll already in progress; skipping this tick');
      return;
    }
    this.running = true;
    const startedAt = Date.now();
    try {
      await withRetry(() => this.pipeline.run(), {
        label: 'poll-cycle',
        retries: 2,
        baseDelayMs: 2000,
      });
      this.lastError = null;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      log.error({ err }, 'Poll cycle failed after retries');
    } finally {
      this.running = false;
      this.lastRunAt = new Date();
      log.info({ durationMs: Date.now() - startedAt }, 'Poll cycle finished');
    }
  }

  /** Start the cron schedule. */
  start(): void {
    if (!cron.validate(config.scheduler.pollCron)) {
      throw new Error(`Invalid POLL_CRON expression: ${config.scheduler.pollCron}`);
    }
    this.task = cron.schedule(config.scheduler.pollCron, () => {
      void this.runOnce();
    });
    log.info({ cron: config.scheduler.pollCron }, 'Poll scheduler started');

    if (config.scheduler.pollOnStartup) {
      log.info('Running initial poll on startup');
      void this.runOnce();
    }
  }

  stop(): void {
    this.task?.stop();
    this.task = null;
  }

  status() {
    return {
      cron: config.scheduler.pollCron,
      running: this.running,
      lastRunAt: this.lastRunAt?.toISOString() ?? null,
      lastError: this.lastError,
    };
  }
}
