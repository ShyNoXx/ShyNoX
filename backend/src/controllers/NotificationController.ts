/** HTTP controller for sending a test notification + viewing recent history. */
import { Request, Response } from 'express';
import { z } from 'zod';
import { DeviceRepository } from '../repositories/DeviceRepository';
import { NotificationHistoryRepository } from '../repositories/NotificationHistoryRepository';
import { createChannels } from '../services/channels';
import { NotificationChannel, NotificationPayload } from '../services/NotificationChannel';
import { PushService } from '../services/PushService';
import { ValidationError } from '../utils/errors';

const testSchema = z.object({
  // APNs only: target a specific device token instead of every channel.
  token: z.string().optional(),
  title: z.string().min(1).max(200).default('Anime Tracker'),
  body: z.string().min(1).max(500).default('This is a test notification.'),
  animeId: z.number().int().positive().default(0),
});

export class NotificationController {
  constructor(
    private readonly channels: NotificationChannel[] = createChannels(),
    private readonly historyRepo = new NotificationHistoryRepository(),
    private readonly deviceRepo = new DeviceRepository(),
  ) {}

  private get push(): PushService | undefined {
    return this.channels.find((c): c is PushService => c instanceof PushService);
  }

  test = async (req: Request, res: Response): Promise<void> => {
    const body = testSchema.parse(req.body);
    const payload: NotificationPayload = {
      title: body.title,
      body: body.body,
      animeId: body.animeId,
      eventType: 'NEW_EPISODE',
    };

    // Token path is APNs-specific (used to validate a single device).
    if (body.token) {
      if (!this.push?.isConfigured) {
        throw new ValidationError('APNs is not configured on this server');
      }
      res.json({ data: { apns: await this.push.sendToToken(body.token, payload) } });
      return;
    }

    const configured = this.channels.filter((c) => c.isConfigured);
    if (configured.length === 0) {
      throw new ValidationError('No notification channels are configured on this server');
    }

    // Dispatch to every configured channel and report a per-channel breakdown.
    const entries = await Promise.all(
      configured.map(async (channel) => [channel.name, await channel.send(payload)] as const),
    );
    res.json({ data: Object.fromEntries(entries) });
  };

  history = async (_req: Request, res: Response): Promise<void> => {
    res.json({ data: await this.historyRepo.recent() });
  };

  stats = async (_req: Request, res: Response): Promise<void> => {
    res.json({
      data: {
        devices: await this.deviceRepo.count(),
        channels: this.channels.map((c) => ({ name: c.name, configured: c.isConfigured })),
      },
    });
  };
}
