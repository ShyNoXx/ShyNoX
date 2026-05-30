/**
 * Generic async retry helper with exponential backoff and jitter.
 * Used by the scheduler and provider layers to survive transient failures.
 */
import { logger } from './logger';

export interface RetryOptions {
  retries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  /** Optional predicate to decide whether a given error is retryable. */
  shouldRetry?: (error: unknown) => boolean;
  label?: string;
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function withRetry<T>(fn: () => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const {
    retries = 3,
    baseDelayMs = 500,
    maxDelayMs = 10_000,
    shouldRetry = () => true,
    label = 'operation',
  } = options;

  let attempt = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      return await fn();
    } catch (error) {
      attempt += 1;
      if (attempt > retries || !shouldRetry(error)) {
        throw error;
      }
      const backoff = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
      const jitter = Math.random() * backoff * 0.25;
      const wait = Math.round(backoff + jitter);
      logger.warn(
        { label, attempt, retries, wait, err: error instanceof Error ? error.message : error },
        'Retrying after failure',
      );
      await delay(wait);
    }
  }
}
