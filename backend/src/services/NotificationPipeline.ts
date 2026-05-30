/**
 * Orchestrates: detect changes -> dedupe via history -> dispatch push.
 *
 * This is the single entry point the scheduler invokes. It guarantees no
 * duplicate notifications by atomically claiming each event in
 * notification_history (UNIQUE constraint) *before* sending push.
 */
import { NotificationHistoryRepository } from '../repositories/NotificationHistoryRepository';
import { logger } from '../utils/logger';
import { ChangeDetectionService } from './ChangeDetectionService';
import { PushService } from './PushService';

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
    private readonly push = new PushService(),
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

        const result = await this.push.broadcast({
          title: event.notificationTitle,
          body: event.notificationBody,
          animeId: event.animeId,
          eventType: event.type,
        });
        if (result.sent > 0) notificationsSent += 1;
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
