/**
 * Notification channel abstraction.
 *
 * A channel is any sink that can deliver a detected event to the user: APNs
 * (native iOS push), a Discord webhook, e-mail, etc. The pipeline fans every
 * event out to all *configured* channels, so adding a new delivery mechanism is
 * just a matter of implementing this interface and registering it in the
 * channel factory.
 */
import { NotificationEventType } from '../types/domain';

/** Provider-agnostic payload describing a single user-facing notification. */
export interface NotificationPayload {
  title: string;
  body: string;
  animeId: number;
  eventType: NotificationEventType;
}

/** Outcome of dispatching one payload through one channel. */
export interface ChannelResult {
  sent: number;
  failed: number;
}

export interface NotificationChannel {
  /** Stable identifier used in logs and the /notifications/stats endpoint. */
  readonly name: string;
  /** True when the channel has everything it needs to deliver. */
  readonly isConfigured: boolean;
  /** Deliver the payload. Implementations must never throw — return failures. */
  send(payload: NotificationPayload): Promise<ChannelResult>;
}
