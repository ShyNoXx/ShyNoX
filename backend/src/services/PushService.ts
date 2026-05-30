/**
 * Apple Push Notification service.
 *
 * Wraps the `apn` library with token-based (.p8) auth. Sends alert
 * notifications to every registered device and prunes tokens that APNs reports
 * as permanently invalid (status 410 / BadDeviceToken).
 */
import { readFileSync } from 'node:fs';
import apn from 'apn';
import { config } from '../config/env';
import { DeviceRepository } from '../repositories/DeviceRepository';
import { logger } from '../utils/logger';
import {
  ChannelResult,
  NotificationChannel,
  NotificationPayload,
} from './NotificationChannel';

const log = logger.child({ module: 'push' });

/** Retained alias for callers that referenced the APNs-specific payload type. */
export type PushPayload = NotificationPayload;

export interface PushResult extends ChannelResult {
  pruned: number;
}

export class PushService implements NotificationChannel {
  readonly name = 'apns';
  private provider: apn.Provider | null = null;
  private readonly deviceRepo: DeviceRepository;

  constructor(deviceRepo = new DeviceRepository()) {
    this.deviceRepo = deviceRepo;
    if (config.apns.enabled) this.initProvider();
  }

  private resolveKey(): string | undefined {
    if (config.apns.keyPath) {
      try {
        return readFileSync(config.apns.keyPath, 'utf8');
      } catch (err) {
        log.error({ err, path: config.apns.keyPath }, 'Failed to read APNs key file');
        return undefined;
      }
    }
    if (config.apns.keyContent) {
      // Support base64-encoded contents (handy for env-var delivery on Railway).
      const raw = config.apns.keyContent;
      return raw.includes('BEGIN PRIVATE KEY')
        ? raw
        : Buffer.from(raw, 'base64').toString('utf8');
    }
    return undefined;
  }

  private initProvider(): void {
    const key = this.resolveKey();
    if (!key || !config.apns.keyId || !config.apns.teamId) {
      log.warn('APNs enabled but key/keyId/teamId incomplete — push disabled');
      return;
    }
    this.provider = new apn.Provider({
      token: { key, keyId: config.apns.keyId, teamId: config.apns.teamId },
      production: config.apns.production,
    });
    log.info({ production: config.apns.production }, 'APNs provider initialised');
  }

  get isConfigured(): boolean {
    return this.provider !== null;
  }

  /** Build a configured APNs notification from a payload. */
  private buildNotification(payload: PushPayload): apn.Notification {
    const note = new apn.Notification();
    note.topic = config.apns.bundleId ?? '';
    note.alert = { title: payload.title, body: payload.body };
    note.sound = 'default';
    note.priority = 10; // deliver immediately for user-facing alerts
    // Custom data so the app can deep-link to the right anime on tap.
    note.payload = { animeId: payload.animeId, eventType: payload.eventType };
    return note;
  }

  /** Send to a single token (used by the /notifications/test endpoint). */
  async sendToToken(token: string, payload: PushPayload): Promise<PushResult> {
    return this.dispatch([token], payload);
  }

  /** Broadcast to every registered device. */
  async broadcast(payload: PushPayload): Promise<PushResult> {
    const tokens = await this.deviceRepo.allTokens();
    return this.dispatch(tokens, payload);
  }

  /** NotificationChannel entry point — broadcasts to all devices. */
  async send(payload: NotificationPayload): Promise<ChannelResult> {
    return this.broadcast(payload);
  }

  private async dispatch(tokens: string[], payload: PushPayload): Promise<PushResult> {
    if (!this.provider) {
      log.warn({ payload }, 'APNs not configured; skipping push');
      return { sent: 0, failed: tokens.length, pruned: 0 };
    }
    if (tokens.length === 0) return { sent: 0, failed: 0, pruned: 0 };

    const note = this.buildNotification(payload);
    const result = await this.provider.send(note, tokens);

    let pruned = 0;
    for (const failure of result.failed) {
      // 410 (Unregistered) or BadDeviceToken => prune so we stop retrying.
      const reason = failure.response?.reason;
      if (failure.status === '410' || reason === 'BadDeviceToken' || reason === 'Unregistered') {
        if (failure.device) {
          await this.deviceRepo.remove(failure.device);
          pruned += 1;
        }
      } else {
        log.warn({ status: failure.status, reason }, 'APNs delivery failure');
      }
    }

    const summary: PushResult = {
      sent: result.sent.length,
      failed: result.failed.length,
      pruned,
    };
    log.info({ ...summary, eventType: payload.eventType, animeId: payload.animeId }, 'Push dispatched');
    return summary;
  }

  /** Gracefully shut down the underlying connection pool. */
  shutdown(): void {
    this.provider?.shutdown();
  }
}
