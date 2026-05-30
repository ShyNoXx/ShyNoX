/** HTTP controller for device-token registration. */
import { Request, Response } from 'express';
import { z } from 'zod';
import { DeviceRepository } from '../repositories/DeviceRepository';

const registerSchema = z.object({
  // APNs device tokens are 64 hex chars (legacy) or longer; accept hex strings.
  token: z.string().regex(/^[a-fA-F0-9]+$/, 'Token must be hex').min(32).max(400),
  platform: z.enum(['ios']).default('ios'),
});

const unregisterSchema = z.object({
  token: z.string().min(1),
});

export class DeviceController {
  constructor(private readonly repo = new DeviceRepository()) {}

  register = async (req: Request, res: Response): Promise<void> => {
    const body = registerSchema.parse(req.body);
    const device = await this.repo.register(body.token, body.platform);
    res.status(201).json({ data: { id: device.id, registered: true } });
  };

  unregister = async (req: Request, res: Response): Promise<void> => {
    const body = unregisterSchema.parse(req.body);
    await this.repo.remove(body.token);
    res.json({ data: { registered: false } });
  };
}
