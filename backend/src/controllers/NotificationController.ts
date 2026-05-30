/** HTTP controller for sending a test push + viewing recent history. */
import { Request, Response } from 'express';
import { z } from 'zod';
import { DeviceRepository } from '../repositories/DeviceRepository';
import { NotificationHistoryRepository } from '../repositories/NotificationHistoryRepository';
import { PushService } from '../services/PushService';
import { ValidationError } from '../utils/errors';

const testSchema = z.object({
  // Send to a specific token, or omit to broadcast to all devices.
  token: z.string().optional(),
  title: z.string().min(1).max(200).default('Anime Tracker'),
  body: z.string().min(1).max(500).default('This is a test notification.'),
  animeId: z.number().int().positive().default(0),
});

export class NotificationController {
  constructor(
    private readonly push = new PushService(),
    private readonly historyRepo = new NotificationHistoryRepository(),
    private readonly deviceRepo = new DeviceRepository(),
  ) {}

  test = async (req: Request, res: Response): Promise<void> => {
    const body = testSchema.parse(req.body);
    if (!this.push.isConfigured) {
      throw new ValidationError('APNs is not configured on this server');
    }
    const payload = {
      title: body.title,
      body: body.body,
      animeId: body.animeId,
      eventType: 'NEW_EPISODE' as const,
    };
    const result = body.token
      ? await this.push.sendToToken(body.token, payload)
      : await this.push.broadcast(payload);
    res.json({ data: result });
  };

  history = async (_req: Request, res: Response): Promise<void> => {
    res.json({ data: await this.historyRepo.recent() });
  };

  stats = async (_req: Request, res: Response): Promise<void> => {
    res.json({
      data: {
        devices: await this.deviceRepo.count(),
        apnsConfigured: this.push.isConfigured,
      },
    });
  };
}
