/**
 * AniList implementation of the AnimeProvider abstraction.
 *
 * Talks to the public AniList GraphQL API, applies a polite client-side rate
 * limiter, retries transient failures, and maps raw AniList media objects into
 * the provider-agnostic domain shapes.
 */
import fetch from 'cross-fetch';
import { config } from '../../config/env';
import { AnimeDetail, AnimeStatus, AnimeSummary, NextEpisode } from '../../types/domain';
import { UpstreamError } from '../../utils/errors';
import { logger } from '../../utils/logger';
import { withRetry } from '../../utils/retry';
import { AnimeProvider } from '../AnimeProvider';
import {
  AIRING_QUERY,
  DETAIL_QUERY,
  DETAILS_BATCH_QUERY,
  LIST_QUERY,
  SEARCH_QUERY,
} from './queries';

const log = logger.child({ module: 'anilist' });

/** Minimal shape of the AniList media objects we consume. */
interface AniListMedia {
  id: number;
  title: { romaji?: string; english?: string; native?: string };
  coverImage?: { extraLarge?: string; large?: string; medium?: string };
  bannerImage?: string | null;
  status?: string;
  format?: string | null;
  season?: string | null;
  seasonYear?: number | null;
  description?: string | null;
  episodes?: number | null;
  averageScore?: number | null;
  genres?: string[];
  startDate?: { year?: number | null; month?: number | null; day?: number | null };
  nextAiringEpisode?: { episode: number; airingAt: number; timeUntilAiring: number } | null;
}

/** Simple token-bucket-ish spacing limiter to stay under AniList's quota. */
class RateLimiter {
  private queue: Promise<void> = Promise.resolve();
  private readonly minIntervalMs: number;
  private lastRun = 0;

  constructor(perMinute: number) {
    this.minIntervalMs = Math.ceil(60_000 / perMinute);
  }

  schedule<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      const wait = Math.max(0, this.lastRun + this.minIntervalMs - Date.now());
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      this.lastRun = Date.now();
    });
    this.queue = run.catch(() => undefined);
    return run.then(fn);
  }
}

function mapStatus(status?: string): AnimeStatus {
  switch (status) {
    case 'NOT_YET_RELEASED':
    case 'RELEASING':
    case 'FINISHED':
    case 'HIATUS':
    case 'CANCELLED':
      return status;
    default:
      return 'UNKNOWN';
  }
}

function pickTitle(title: AniListMedia['title']): string {
  return title.english || title.romaji || title.native || 'Untitled';
}

function seasonLabel(media: AniListMedia): string | null {
  if (media.season && media.seasonYear) return `${media.season} ${media.seasonYear}`;
  if (media.seasonYear) return String(media.seasonYear);
  return null;
}

function isoStartDate(date?: AniListMedia['startDate']): string | null {
  if (!date?.year) return null;
  const mm = String(date.month ?? 1).padStart(2, '0');
  const dd = String(date.day ?? 1).padStart(2, '0');
  return `${date.year}-${mm}-${dd}`;
}

function toSummary(media: AniListMedia): AnimeSummary {
  return {
    id: media.id,
    title: pickTitle(media.title),
    posterUrl: media.coverImage?.extraLarge || media.coverImage?.large || media.coverImage?.medium || null,
    bannerUrl: media.bannerImage ?? null,
    status: mapStatus(media.status),
    format: media.format ?? null,
    seasonLabel: seasonLabel(media),
  };
}

function toDetail(media: AniListMedia): AnimeDetail {
  const next: NextEpisode | null = media.nextAiringEpisode
    ? {
        episode: media.nextAiringEpisode.episode,
        airingAt: media.nextAiringEpisode.airingAt,
        timeUntilAiring: media.nextAiringEpisode.timeUntilAiring,
      }
    : null;

  // The highest aired episode is (next episode - 1) when one is scheduled;
  // otherwise the total episode count for finished shows.
  const airedEpisodes = next
    ? Math.max(0, next.episode - 1)
    : mapStatus(media.status) === 'FINISHED'
      ? media.episodes ?? null
      : null;

  return {
    ...toSummary(media),
    description: media.description ?? null,
    episodes: media.episodes ?? null,
    airedEpisodes,
    nextEpisode: next,
    startDate: isoStartDate(media.startDate),
    averageScore: media.averageScore ?? null,
    genres: media.genres ?? [],
  };
}

export class AniListProvider implements AnimeProvider {
  public readonly name = 'anilist';
  private readonly limiter = new RateLimiter(config.anilist.rateLimitPerMin);

  private async request<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    return this.limiter.schedule(() =>
      withRetry(
        async () => {
          const res = await fetch(config.anilist.url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ query, variables }),
          });

          if (res.status === 429) {
            // Honour AniList's Retry-After so backoff is meaningful.
            const retryAfter = Number(res.headers.get('retry-after') ?? '1');
            throw new UpstreamError('AniList rate limited', { retryAfter });
          }
          if (!res.ok) {
            throw new UpstreamError(`AniList HTTP ${res.status}`);
          }

          const json = (await res.json()) as { data?: T; errors?: unknown };
          if (json.errors) {
            throw new UpstreamError('AniList GraphQL error', json.errors);
          }
          return json.data as T;
        },
        { label: 'anilist.request', retries: 3, baseDelayMs: 1000 },
      ),
    );
  }

  async search(query: string, perPage = 25): Promise<AnimeSummary[]> {
    const data = await this.request<{ Page: { media: AniListMedia[] } }>(SEARCH_QUERY, {
      search: query,
      perPage,
    });
    return data.Page.media.map(toSummary);
  }

  async trending(perPage = 20): Promise<AnimeSummary[]> {
    const data = await this.request<{ Page: { media: AniListMedia[] } }>(LIST_QUERY('TRENDING_DESC'), {
      perPage,
    });
    return data.Page.media.map(toSummary);
  }

  async popular(perPage = 20): Promise<AnimeSummary[]> {
    const data = await this.request<{ Page: { media: AniListMedia[] } }>(LIST_QUERY('POPULARITY_DESC'), {
      perPage,
    });
    return data.Page.media.map(toSummary);
  }

  async airing(perPage = 20): Promise<AnimeSummary[]> {
    const data = await this.request<{ Page: { media: AniListMedia[] } }>(AIRING_QUERY, { perPage });
    return data.Page.media.map(toSummary);
  }

  async detail(id: number): Promise<AnimeDetail | null> {
    const data = await this.request<{ Media: AniListMedia | null }>(DETAIL_QUERY, { id });
    return data.Media ? toDetail(data.Media) : null;
  }

  async details(ids: number[]): Promise<AnimeDetail[]> {
    if (ids.length === 0) return [];
    // AniList caps a page at 50; chunk to be safe.
    const chunks: number[][] = [];
    for (let i = 0; i < ids.length; i += 50) chunks.push(ids.slice(i, i + 50));

    const results: AnimeDetail[] = [];
    for (const chunk of chunks) {
      const data = await this.request<{ Page: { media: AniListMedia[] } }>(DETAILS_BATCH_QUERY, {
        ids: chunk,
        perPage: chunk.length,
      });
      results.push(...data.Page.media.map(toDetail));
    }
    log.debug({ count: results.length }, 'Fetched batch details');
    return results;
  }
}
