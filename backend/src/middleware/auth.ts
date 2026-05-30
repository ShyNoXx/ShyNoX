/**
 * Optional API-key authentication.
 *
 * If `API_KEYS` is configured, every request must carry a matching `x-api-key`
 * header. If no keys are configured (local dev), auth is a no-op. The /health
 * endpoint is always public.
 */
import { NextFunction, Request, Response } from 'express';
import { config } from '../config/env';
import { UnauthorizedError } from '../utils/errors';

export function apiKeyAuth(req: Request, _res: Response, next: NextFunction): void {
  if (config.apiKeys.length === 0) {
    next();
    return;
  }
  const provided = req.header('x-api-key');
  if (!provided || !config.apiKeys.includes(provided)) {
    next(new UnauthorizedError('Missing or invalid API key'));
    return;
  }
  next();
}
