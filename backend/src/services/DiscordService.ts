/**
 * Discord notification channel.
 *
 * Delivers events by POSTing a rich embed to an incoming-webhook URL. Requires
 * no Apple Developer account — handy when native APNs push isn't available.
 * Create a webhook via: Server Settings -> Integrations -> Webhooks -> New.
 */
import { config } from '../config/env';
import { NotificationEventType } from '../types/domain';
import { logger } from '../utils/logger';
import { withRetry } from '../utils/retry';
import { ChannelResult, NotificationChannel, NotificationPayload } from './NotificationChannel';

const log = logger.child({ module: 'discord' });

/** Embed accent colour (decimal RGB) per event type — purely cosmetic. */
const EVENT_COLORS: Record<NotificationEventType, number> = {
  NEW_EPISODE: 0x5865f2, // blurple
  SEASON_ANNOUNCEMENT: 0xfee75c, // yellow
  SEASON_RELEASE: 0x57f287, // green
  RELEASE_DATE: 0xeb459e, // pink
};

/** The subset of Discord's webhook payload we care about. */
export interface DiscordMessage {
  username?: string;
  embeds: Array<{
    title: string;
    description: string;
    url?: string;
    color: number;
    timestamp: string;
  }>;
}

/** Pure builder — kept separate so it can be unit-tested without HTTP. */
export function buildDiscordMessage(
  payload: NotificationPayload,
  username?: string,
): DiscordMessage {
  return {
    ...(username ? { username } : {}),
    embeds: [
      {
        title: payload.title,
        description: payload.body,
        // Deep-link to the AniList page when we have a real anime id.
        ...(payload.animeId > 0
          ? { url: `https://anilist.co/anime/${payload.animeId}` }
          : {}),
        color: EVENT_COLORS[payload.eventType],
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

export class DiscordService implements NotificationChannel {
  readonly name = 'discord';
  private readonly webhookUrl?: string;
  private readonly username?: string;

  constructor(
    webhookUrl = config.discord.webhookUrl,
    username = config.discord.username,
  ) {
    this.webhookUrl = config.discord.enabled ? webhookUrl : undefined;
    this.username = username;
  }

  get isConfigured(): boolean {
    return Boolean(this.webhookUrl);
  }

  async send(payload: NotificationPayload): Promise<ChannelResult> {
    if (!this.webhookUrl) {
      log.warn({ payload }, 'Discord webhook not configured; skipping');
      return { sent: 0, failed: 1 };
    }

    const message = buildDiscordMessage(payload, this.username);

    try {
      // Retry transient errors (network blips, 5xx, 429) with backoff.
      await withRetry(
        async () => {
          const res = await fetch(this.webhookUrl as string, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(message),
          });
          if (!res.ok) {
            throw new Error(`Discord webhook responded ${res.status}`);
          }
        },
        { label: 'discord-send', retries: 2, baseDelayMs: 1000 },
      );
      log.info(
        { eventType: payload.eventType, animeId: payload.animeId },
        'Discord notification sent',
      );
      return { sent: 1, failed: 0 };
    } catch (err) {
      log.error({ err, animeId: payload.animeId }, 'Discord delivery failed');
      return { sent: 0, failed: 1 };
    }
  }
}
