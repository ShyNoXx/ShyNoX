/** Data access for registered APNs devices. */
import { query } from '../db/pool';

export interface DeviceRow {
  id: string;
  token: string;
  platform: string;
  created_at: string;
  updated_at: string;
}

export class DeviceRepository {
  /** Upsert a device token, refreshing `updated_at` on conflict. */
  async register(token: string, platform = 'ios'): Promise<DeviceRow> {
    const result = await query<DeviceRow>(
      `INSERT INTO devices (token, platform)
       VALUES ($1, $2)
       ON CONFLICT (token) DO UPDATE SET updated_at = now(), platform = EXCLUDED.platform
       RETURNING *`,
      [token, platform],
    );
    return result.rows[0];
  }

  /** Remove a device token (e.g. after APNs reports it unregistered). */
  async remove(token: string): Promise<void> {
    await query('DELETE FROM devices WHERE token = $1', [token]);
  }

  /** All active device tokens — the broadcast target for notifications. */
  async allTokens(): Promise<string[]> {
    const result = await query<{ token: string }>('SELECT token FROM devices');
    return result.rows.map((r) => r.token);
  }

  async count(): Promise<number> {
    const result = await query<{ count: string }>('SELECT COUNT(*)::text AS count FROM devices');
    return Number(result.rows[0]?.count ?? 0);
  }
}
