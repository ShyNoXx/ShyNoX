/**
 * Data access for the append-only notification history.
 *
 * The UNIQUE constraint on (anime_id, event_type, event_key) is the hard
 * guarantee against duplicate notifications. `recordIfNew` relies on
 * `ON CONFLICT DO NOTHING` to atomically claim an event.
 */
import { query } from '../db/pool';
import { NotificationEventType } from '../types/domain';

export interface NotificationHistoryRow {
  id: string;
  anime_id: number;
  event_type: string;
  event_key: string;
  title: string;
  body: string;
  sent_at: string;
}

export interface RecordInput {
  animeId: number;
  eventType: NotificationEventType;
  eventKey: string;
  title: string;
  body: string;
}

export class NotificationHistoryRepository {
  /**
   * Atomically record a notification event. Returns the row if it was newly
   * inserted, or null if this exact event was already recorded (duplicate).
   */
  async recordIfNew(input: RecordInput): Promise<NotificationHistoryRow | null> {
    const result = await query<NotificationHistoryRow>(
      `INSERT INTO notification_history (anime_id, event_type, event_key, title, body)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (anime_id, event_type, event_key) DO NOTHING
       RETURNING *`,
      [input.animeId, input.eventType, input.eventKey, input.title, input.body],
    );
    return result.rows[0] ?? null;
  }

  async recent(limit = 50): Promise<NotificationHistoryRow[]> {
    const result = await query<NotificationHistoryRow>(
      'SELECT * FROM notification_history ORDER BY sent_at DESC LIMIT $1',
      [limit],
    );
    return result.rows;
  }
}
