/**
 * Catalog + follow-management service.
 *
 * Wraps the provider (search/lists/detail) and the follow repositories so
 * controllers stay thin. Following an anime also seeds its initial state
 * snapshot, so the very first poll doesn't fire spurious "new" notifications.
 */
import { AnimeProvider, getProvider } from '../providers';
import { AnimeStateRepository } from '../repositories/AnimeStateRepository';
import { FollowedAnimeRepository, FollowedAnimeRow } from '../repositories/FollowedAnimeRepository';
import { AnimeDetail, AnimeSummary } from '../types/domain';
import { deriveState } from './ChangeDetectionService';

export class AnimeService {
  constructor(
    private readonly provider: AnimeProvider = getProvider(),
    private readonly followedRepo = new FollowedAnimeRepository(),
    private readonly stateRepo = new AnimeStateRepository(),
  ) {}

  search(q: string): Promise<AnimeSummary[]> {
    return this.provider.search(q);
  }

  trending(): Promise<AnimeSummary[]> {
    return this.provider.trending();
  }

  popular(): Promise<AnimeSummary[]> {
    return this.provider.popular();
  }

  airing(): Promise<AnimeSummary[]> {
    return this.provider.airing();
  }

  detail(id: number): Promise<AnimeDetail | null> {
    return this.provider.detail(id);
  }

  /**
   * Follow an anime. Persists the follow row and seeds the state snapshot from
   * live data so future polls only notify on genuine *changes*.
   */
  async follow(animeId: number, fallbackTitle?: string, fallbackPoster?: string): Promise<FollowedAnimeRow> {
    const detail = await this.provider.detail(animeId);
    const title = detail?.title ?? fallbackTitle ?? `Anime #${animeId}`;
    const poster = detail?.posterUrl ?? fallbackPoster ?? null;

    const row = await this.followedRepo.follow(animeId, title, poster);

    if (detail) {
      const seed = deriveState(detail);
      await this.stateRepo.upsert({ animeId, ...seed, rawSnapshot: detail });
    }
    return row;
  }

  async unfollow(animeId: number): Promise<void> {
    await this.followedRepo.unfollow(animeId);
  }

  list(): Promise<FollowedAnimeRow[]> {
    return this.followedRepo.list();
  }
}
