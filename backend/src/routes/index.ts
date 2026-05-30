/**
 * REST API route definitions.
 *
 * Endpoints (all JSON):
 *   GET  /health
 *   GET  /anime/search?q=
 *   GET  /anime/trending | /popular | /airing
 *   GET  /anime/:id
 *   GET  /anime/following
 *   POST /anime/follow | /anime/unfollow
 *   POST /device/register | /device/unregister
 *   POST /notifications/test
 *   GET  /notifications/history | /notifications/stats
 */
import { Router } from 'express';
import { pool } from '../db/pool';
import { apiKeyAuth } from '../middleware/auth';
import { AnimeController } from '../controllers/AnimeController';
import { DeviceController } from '../controllers/DeviceController';
import { NotificationController } from '../controllers/NotificationController';
import { PollScheduler } from '../scheduler/PollScheduler';
import { asyncHandler } from '../utils/asyncHandler';

export function buildRouter(scheduler: PollScheduler): Router {
  const router = Router();

  const anime = new AnimeController();
  const device = new DeviceController();
  const notifications = new NotificationController();

  // --- Health (public, no auth) -------------------------------------------
  router.get(
    '/health',
    asyncHandler(async (_req, res) => {
      let db = false;
      try {
        await pool.query('SELECT 1');
        db = true;
      } catch {
        db = false;
      }
      res.status(db ? 200 : 503).json({
        status: db ? 'ok' : 'degraded',
        db,
        scheduler: scheduler.status(),
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
      });
    }),
  );

  // Everything below requires the API key (if configured).
  router.use(apiKeyAuth);

  // --- Catalog ------------------------------------------------------------
  router.get('/anime/search', asyncHandler(anime.search));
  router.get('/anime/trending', asyncHandler(anime.trending));
  router.get('/anime/popular', asyncHandler(anime.popular));
  router.get('/anime/airing', asyncHandler(anime.airing));
  router.get('/anime/following', asyncHandler(anime.following));
  router.get('/anime/:id', asyncHandler(anime.detail));

  // --- Follow management --------------------------------------------------
  router.post('/anime/follow', asyncHandler(anime.follow));
  router.post('/anime/unfollow', asyncHandler(anime.unfollow));

  // --- Devices ------------------------------------------------------------
  router.post('/device/register', asyncHandler(device.register));
  router.post('/device/unregister', asyncHandler(device.unregister));

  // --- Notifications ------------------------------------------------------
  router.post('/notifications/test', asyncHandler(notifications.test));
  router.get('/notifications/history', asyncHandler(notifications.history));
  router.get('/notifications/stats', asyncHandler(notifications.stats));

  // --- Manual trigger (handy for testing the detection engine) ------------
  router.post(
    '/admin/poll',
    asyncHandler(async (_req, res) => {
      await scheduler.runOnce();
      res.json({ data: scheduler.status() });
    }),
  );

  return router;
}
