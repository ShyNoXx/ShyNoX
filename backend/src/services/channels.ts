/**
 * Channel registry.
 *
 * Builds the set of notification channels the app should use. Every channel is
 * instantiated, but the pipeline only delivers through the ones reporting
 * `isConfigured`, so an operator enables a channel purely via env vars.
 */
import { logger } from '../utils/logger';
import { DiscordService } from './DiscordService';
import { NotificationChannel } from './NotificationChannel';
import { PushService } from './PushService';

const log = logger.child({ module: 'channels' });

/** Instantiate all known channels. Order determines dispatch order. */
export function createChannels(): NotificationChannel[] {
  const channels: NotificationChannel[] = [new PushService(), new DiscordService()];
  const configured = channels.filter((c) => c.isConfigured).map((c) => c.name);
  log.info({ configured }, 'Notification channels initialised');
  return channels;
}
