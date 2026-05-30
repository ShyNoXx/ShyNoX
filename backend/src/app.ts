/** Express application factory (separated from server boot for testability). */
import cors from 'cors';
import express, { Express } from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { buildRouter } from './routes';
import { PollScheduler } from './scheduler/PollScheduler';
import { logger } from './utils/logger';

export function createApp(scheduler: PollScheduler): Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '256kb' }));
  app.use(pinoHttp({ logger }));

  // Global rate limit to protect the personal server from abuse.
  app.use(
    rateLimit({
      windowMs: 60_000,
      max: 120,
      standardHeaders: true,
      legacyHeaders: false,
      // Health checks shouldn't be rate limited.
      skip: (req) => req.path === '/health',
    }),
  );

  app.use('/', buildRouter(scheduler));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
