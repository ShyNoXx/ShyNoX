/**
 * Provider abstraction.
 *
 * Any anime data source (AniList today, MyAnimeList/Kitsu/etc. later) implements
 * this interface. Services and controllers depend only on `AnimeProvider`, so a
 * new source can be added without touching the iOS app or business logic — only
 * a new implementation + a one-line registration in the provider factory.
 */
import { AnimeDetail, AnimeSummary } from '../types/domain';

export interface AnimeProvider {
  /** Stable identifier for the provider, e.g. "anilist". */
  readonly name: string;

  /** Free-text search for anime by title. */
  search(query: string, perPage?: number): Promise<AnimeSummary[]>;

  /** Trending anime right now. */
  trending(perPage?: number): Promise<AnimeSummary[]>;

  /** All-time / season popular anime. */
  popular(perPage?: number): Promise<AnimeSummary[]>;

  /** Anime currently airing. */
  airing(perPage?: number): Promise<AnimeSummary[]>;

  /** Full detail for a single anime id. */
  detail(id: number): Promise<AnimeDetail | null>;

  /**
   * Batch detail fetch used by the change-detection scheduler.
   * Implementations should batch where the upstream API allows it.
   */
  details(ids: number[]): Promise<AnimeDetail[]>;
}
