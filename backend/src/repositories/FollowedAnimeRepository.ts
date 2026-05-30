/** Data access for the followed-anime list. */
import { query } from '../db/pool';

export interface FollowedAnimeRow {
  id: string;
  anime_id: number;
  title: string;
  poster_url: string | null;
  created_at: string;
}

export class FollowedAnimeRepository {
  async follow(animeId: number, title: string, posterUrl: string | null): Promise<FollowedAnimeRow> {
    const result = await query<FollowedAnimeRow>(
      `INSERT INTO followed_anime (anime_id, title, poster_url)
       VALUES ($1, $2, $3)
       ON CONFLICT (anime_id) DO UPDATE SET title = EXCLUDED.title, poster_url = EXCLUDED.poster_url
       RETURNING *`,
      [animeId, title, posterUrl],
    );
    return result.rows[0];
  }

  async unfollow(animeId: number): Promise<void> {
    // anime_state cascades via FK; notification_history is intentionally kept.
    await query('DELETE FROM followed_anime WHERE anime_id = $1', [animeId]);
  }

  async list(): Promise<FollowedAnimeRow[]> {
    const result = await query<FollowedAnimeRow>(
      'SELECT * FROM followed_anime ORDER BY created_at DESC',
    );
    return result.rows;
  }

  async ids(): Promise<number[]> {
    const result = await query<{ anime_id: number }>('SELECT anime_id FROM followed_anime');
    return result.rows.map((r) => r.anime_id);
  }

  async count(): Promise<number> {
    const result = await query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM followed_anime',
    );
    return Number(result.rows[0]?.count ?? 0);
  }
}
