/**
 * Orchestrates: detect changes -> dedupe via history -> dispatch to channels.
 *
 * This is the single entry point the scheduler invokes. It guarantees no
 * duplicate notifications by atomically claiming each event in
 * notification_history (UNIQUE constraint) *before* fanning the event out to
 * every configured channel (APNs, Discord, ...).
 */
import { NotificationHistoryRepository } from '../repositories/NotificationHistoryRepository';
import { logger } from '../utils/logger';
import { ChangeDetectionService } from './ChangeDetectionService';
import { createChannels } from './channels';
import { NotificationChannel } from './NotificationChannel';

const log = logger.child({ module: 'notification-pipeline' });

export interface PipelineResult {
  animeChecked: number;
  eventsDetected: number;
  notificationsSent: number;
  duplicatesSkipped: number;
}

export class NotificationPipeline {
  constructor(
    private readonly detector = new ChangeDetectionService(),
    private readonly historyRepo = new NotificationHistoryRepository(),
    private readonly channels: NotificationChannel[] = createChannels(),
  ) {}

  async run(): Promise<PipelineResult> {
    const detections = await this.detector.detectAll();

    let eventsDetected = 0;
    let notificationsSent = 0;
    let duplicatesSkipped = 0;

    for (const { events } of detections) {
      for (const event of events) {
        eventsDetected += 1;

        // Atomically claim the event. If null, it was already sent -> skip.
        const recorded = await this.historyRepo.recordIfNew({
          animeId: event.animeId,
          eventType: event.type,
          eventKey: event.eventKey,
          title: event.notificationTitle,
          body: event.notificationBody,
        });

        if (!recorded) {
          duplicatesSkipped += 1;
          log.debug({ animeId: event.animeId, type: event.type }, 'Duplicate event skipped');
          continue;
        }

        // Fan out to every configured channel; count the event as delivered if
        // at least one channel succeeded. A channel failure never blocks others.
        const payload = {
          title: event.notificationTitle,
          body: event.notificationBody,
          animeId: event.animeId,
          eventType: event.type,
        };
        const results = await Promise.all(
          this.channels
            .filter((channel) => channel.isConfigured)
            .map((channel) => channel.send(payload)),
        );
        if (results.some((result) => result.sent > 0)) notificationsSent += 1;
      }
    }

    const summary: PipelineResult = {
      animeChecked: detections.length,
      eventsDetected,
      notificationsSent,
      duplicatesSkipped,
    };
    log.info(summary, 'Notification pipeline run complete');
    return summary;
  }
}
