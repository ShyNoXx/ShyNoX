/**
 * Structured logger built on pino.
 *
 * Use `logger.child({ module: '...' })` to scope logs to a subsystem so the
 * change-detection / scheduler / push pipelines are easy to trace.
 */
import pino from 'pino';
import { config } from '../config/env';

export const logger = pino({
  level: config.logLevel,
  // Pretty transport in dev, raw JSON in production for log aggregation.
  transport: config.isProduction
    ? undefined
    : {
        target: 'pino/file',
        options: { destination: 1 },
      },
  base: { service: 'anime-tracker-backend' },
  redact: {
    paths: ['req.headers["x-api-key"]', 'req.headers.authorization'],
    censor: '[redacted]',
  },
});

export type Logger = typeof logger;
