/**
 * Core domain types shared across the backend.
 *
 * Provider-agnostic: the iOS app and internal services speak these shapes, and
 * each provider (AniList, future MAL, etc.) maps its own response into them.
 */

/** Normalised media status, decoupled from any single provider's enum. */
export type AnimeStatus =
  | 'NOT_YET_RELEASED'
  | 'RELEASING'
  | 'FINISHED'
  | 'HIATUS'
  | 'CANCELLED'
  | 'UNKNOWN';

/** Provider-agnostic representation of an anime title (summary form). */
export interface AnimeSummary {
  id: number;
  title: string;
  posterUrl: string | null;
  bannerUrl: string | null;
  status: AnimeStatus;
  format: string | null;
  seasonLabel: string | null; // e.g. "WINTER 2025"
}

/** A scheduled upcoming episode. */
export interface NextEpisode {
  episode: number;
  airingAt: number; // unix seconds
  timeUntilAiring: number; // seconds
}

/** Full detail used by the detail screen and the change-detection engine. */
export interface AnimeDetail extends AnimeSummary {
  description: string | null;
  episodes: number | null; // total planned episodes, if known
  /** Highest episode number already aired (derived). */
  airedEpisodes: number | null;
  nextEpisode: NextEpisode | null;
  startDate: string | null; // ISO date (YYYY-MM-DD) when known
  averageScore: number | null;
  genres: string[];
}

/** The kinds of events the system can notify about. */
export type NotificationEventType =
  | 'NEW_EPISODE'
  | 'SEASON_ANNOUNCEMENT'
  | 'SEASON_RELEASE'
  | 'RELEASE_DATE';

export interface DetectedEvent {
  animeId: number;
  title: string;
  type: NotificationEventType;
  /** Stable idempotency key — same event instance always yields same key. */
  eventKey: string;
  notificationTitle: string;
  notificationBody: string;
}
