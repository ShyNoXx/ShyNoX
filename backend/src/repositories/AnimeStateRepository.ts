/** Data access for the per-anime last-known state snapshot. */
import { query } from '../db/pool';

export interface AnimeStateRow {
  anime_id: number;
  last_episode: number | null;
  last_status: string | null;
  last_release_date: string | null;
  last_season: string | null;
  raw_snapshot: unknown;
  updated_at: string;
}

export interface AnimeStateInput {
  animeId: number;
  lastEpisode: number | null;
  lastStatus: string | null;
  lastReleaseDate: string | null;
  lastSeason: string | null;
  rawSnapshot: unknown;
}

export class AnimeStateRepository {
  async get(animeId: number): Promise<AnimeStateRow | null> {
    const result = await query<AnimeStateRow>('SELECT * FROM anime_state WHERE anime_id = $1', [
      animeId,
    ]);
    return result.rows[0] ?? null;
  }

  /** Insert or update the snapshot for an anime. */
  async upsert(input: AnimeStateInput): Promise<AnimeStateRow> {
    const result = await query<AnimeStateRow>(
      `INSERT INTO anime_state
         (anime_id, last_episode, last_status, last_release_date, last_season, raw_snapshot, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, now())
       ON CONFLICT (anime_id) DO UPDATE SET
         last_episode = EXCLUDED.last_episode,
         last_status = EXCLUDED.last_status,
         last_release_date = EXCLUDED.last_release_date,
         last_season = EXCLUDED.last_season,
         raw_snapshot = EXCLUDED.raw_snapshot,
         updated_at = now()
       RETURNING *`,
      [
        input.animeId,
        input.lastEpisode,
        input.lastStatus,
        input.lastReleaseDate,
        input.lastSeason,
        JSON.stringify(input.rawSnapshot ?? null),
      ],
    );
    return result.rows[0];
  }
}
