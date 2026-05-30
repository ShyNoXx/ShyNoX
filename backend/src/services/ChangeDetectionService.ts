/**
 * Change-detection engine.
 *
 * The heart of the system. For each followed anime it diffs the live provider
 * detail against the stored snapshot and emits zero or more `DetectedEvent`s:
 *
 *   1. NEW_EPISODE          — aired episode count increased
 *   2. SEASON_ANNOUNCEMENT  — status moved into NOT_YET_RELEASED / a new season label appeared
 *   3. SEASON_RELEASE       — status transitioned to RELEASING
 *   4. RELEASE_DATE         — a concrete start date became known
 *
 * Each event carries a deterministic `eventKey` so the notification-history
 * UNIQUE constraint can guarantee an event is never notified twice, even across
 * restarts or overlapping polls.
 */
import { AnimeStateRepository } from '../repositories/AnimeStateRepository';
import { FollowedAnimeRepository } from '../repositories/FollowedAnimeRepository';
import { AnimeProvider, getProvider } from '../providers';
import { AnimeDetail, DetectedEvent } from '../types/domain';
import { logger } from '../utils/logger';

const log = logger.child({ module: 'change-detection' });

/** Normalised snapshot fields extracted from a live detail payload. */
export interface DerivedState {
  lastEpisode: number | null;
  lastStatus: string | null;
  lastReleaseDate: string | null;
  lastSeason: string | null;
}

/** Project a live detail into the comparable state fields we persist. */
export function deriveState(detail: AnimeDetail): DerivedState {
  return {
    lastEpisode: detail.airedEpisodes,
    lastStatus: detail.status,
    lastReleaseDate: detail.startDate,
    lastSeason: detail.seasonLabel,
  };
}

export class ChangeDetectionService {
  constructor(
    private readonly provider: AnimeProvider = getProvider(),
    private readonly followedRepo = new FollowedAnimeRepository(),
    private readonly stateRepo = new AnimeStateRepository(),
  ) {}

  /**
   * Diff a single live detail against its stored state and return events.
   * Pure with respect to inputs (no DB writes), so it's easy to unit-test.
   */
  detectForAnime(
    detail: AnimeDetail,
    previous: DerivedState | null,
  ): DetectedEvent[] {
    const events: DetectedEvent[] = [];
    const current = deriveState(detail);
    const title = detail.title;

    // First time we ever see this anime — establish a baseline, don't notify.
    if (!previous) return events;

    // 1) NEW EPISODE — aired count increased.
    if (
      current.lastEpisode !== null &&
      (previous.lastEpisode === null || current.lastEpisode > previous.lastEpisode)
    ) {
      // Only notify when there's a genuine increase from a known baseline.
      if (previous.lastEpisode !== null) {
        events.push({
          animeId: detail.id,
          title,
          type: 'NEW_EPISODE',
          eventKey: `ep-${current.lastEpisode}`,
          notificationTitle: title,
          notificationBody: `${title} Episode ${current.lastEpisode} is now available.`,
        });
      }
    }

    // 2) SEASON ANNOUNCEMENT — a new season label appears, or a show that was
    //    finished/cancelled gets a not-yet-released continuation.
    const seasonChanged =
      current.lastSeason !== null && current.lastSeason !== previous.lastSeason;
    const becameUpcoming =
      current.lastStatus === 'NOT_YET_RELEASED' && previous.lastStatus !== 'NOT_YET_RELEASED';
    if (seasonChanged || becameUpcoming) {
      const label = current.lastSeason ?? 'a new season';
      events.push({
        animeId: detail.id,
        title,
        type: 'SEASON_ANNOUNCEMENT',
        eventKey: `season-announce-${current.lastSeason ?? current.lastStatus}`,
        notificationTitle: title,
        notificationBody: `${title} ${label} has been officially announced.`,
      });
    }

    // 3) SEASON RELEASE — status transitioned into RELEASING.
    if (current.lastStatus === 'RELEASING' && previous.lastStatus !== 'RELEASING') {
      events.push({
        animeId: detail.id,
        title,
        type: 'SEASON_RELEASE',
        eventKey: `release-${current.lastSeason ?? 'now'}`,
        notificationTitle: title,
        notificationBody: `${title} has started airing!`,
      });
    }

    // 4) RELEASE DATE — a concrete start date became known.
    if (
      current.lastReleaseDate !== null &&
      current.lastReleaseDate !== previous.lastReleaseDate
    ) {
      const pretty = formatDate(current.lastReleaseDate);
      events.push({
        animeId: detail.id,
        title,
        type: 'RELEASE_DATE',
        eventKey: `date-${current.lastReleaseDate}`,
        notificationTitle: title,
        notificationBody: `${title} release date has been announced: ${pretty}.`,
      });
    }

    return events;
  }

  /**
   * Run detection across all followed anime. Returns the events that should be
   * notified. Persisting state happens here; recording history + sending push
   * is the caller's (NotificationPipeline) responsibility so the two concerns
   * stay decoupled.
   */
  async detectAll(): Promise<{ detail: AnimeDetail; events: DetectedEvent[] }[]> {
    const ids = await this.followedRepo.ids();
    if (ids.length === 0) {
      log.info('No followed anime; nothing to check');
      return [];
    }

    const details = await this.provider.details(ids);
    log.info({ requested: ids.length, received: details.length }, 'Fetched live details');

    const out: { detail: AnimeDetail; events: DetectedEvent[] }[] = [];

    for (const detail of details) {
      const prevRow = await this.stateRepo.get(detail.id);
      const previous: DerivedState | null = prevRow
        ? {
            lastEpisode: prevRow.last_episode,
            lastStatus: prevRow.last_status,
            lastReleaseDate: prevRow.last_release_date,
            lastSeason: prevRow.last_season,
          }
        : null;

      const events = this.detectForAnime(detail, previous);

      // Persist the new snapshot AFTER computing the diff.
      await this.stateRepo.upsert({
        animeId: detail.id,
        ...deriveState(detail),
        rawSnapshot: detail,
      });

      if (events.length > 0) {
        log.info({ animeId: detail.id, count: events.length }, 'Detected events');
        out.push({ detail, events });
      }
    }

    return out;
  }
}

function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}
