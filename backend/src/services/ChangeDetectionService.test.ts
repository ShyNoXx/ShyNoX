/**
 * Unit tests for the pure change-detection logic. Run with: npm test
 * (uses the Node built-in test runner via ts-node/register).
 */
import assert from 'node:assert';
import { test } from 'node:test';
import { AnimeDetail } from '../types/domain';
import { ChangeDetectionService, deriveState, DerivedState } from './ChangeDetectionService';

const svc = new ChangeDetectionService();

function detail(overrides: Partial<AnimeDetail>): AnimeDetail {
  return {
    id: 1,
    title: 'Solo Leveling',
    posterUrl: null,
    bannerUrl: null,
    status: 'RELEASING',
    format: 'TV',
    seasonLabel: 'WINTER 2025',
    description: null,
    episodes: 12,
    airedEpisodes: 5,
    nextEpisode: null,
    startDate: '2025-01-04',
    averageScore: 80,
    genres: [],
    ...overrides,
  };
}

function prevFrom(d: AnimeDetail): DerivedState {
  return deriveState(d);
}

test('no previous state => no events (baseline)', () => {
  const events = svc.detectForAnime(detail({}), null);
  assert.equal(events.length, 0);
});

test('new episode fires exactly once', () => {
  const prev = prevFrom(detail({ airedEpisodes: 5 }));
  const events = svc.detectForAnime(detail({ airedEpisodes: 6 }), prev);
  const ep = events.filter((e) => e.type === 'NEW_EPISODE');
  assert.equal(ep.length, 1);
  assert.match(ep[0].notificationBody, /Episode 6 is now available/);
  assert.equal(ep[0].eventKey, 'ep-6');
});

test('no episode change => no new-episode event', () => {
  const prev = prevFrom(detail({ airedEpisodes: 6 }));
  const events = svc.detectForAnime(detail({ airedEpisodes: 6 }), prev);
  assert.equal(events.filter((e) => e.type === 'NEW_EPISODE').length, 0);
});

test('season release: NOT_YET_RELEASED -> RELEASING fires release', () => {
  const prev = prevFrom(detail({ status: 'NOT_YET_RELEASED', airedEpisodes: null }));
  const events = svc.detectForAnime(detail({ status: 'RELEASING', airedEpisodes: null }), prev);
  assert.equal(events.filter((e) => e.type === 'SEASON_RELEASE').length, 1);
});

test('season announcement: new season label appears', () => {
  const prev = prevFrom(detail({ seasonLabel: 'WINTER 2025' }));
  const events = svc.detectForAnime(detail({ seasonLabel: 'FALL 2025' }), prev);
  assert.equal(events.filter((e) => e.type === 'SEASON_ANNOUNCEMENT').length, 1);
});

test('release date announcement fires when date becomes known', () => {
  const prev = prevFrom(detail({ startDate: null }));
  const events = svc.detectForAnime(detail({ startDate: '2025-10-03' }), prev);
  const rd = events.filter((e) => e.type === 'RELEASE_DATE');
  assert.equal(rd.length, 1);
  assert.match(rd[0].notificationBody, /October 3, 2025/);
  assert.equal(rd[0].eventKey, 'date-2025-10-03');
});

test('stable event keys enable dedup (same diff => same key)', () => {
  const prev = prevFrom(detail({ airedEpisodes: 5 }));
  const a = svc.detectForAnime(detail({ airedEpisodes: 6 }), prev);
  const b = svc.detectForAnime(detail({ airedEpisodes: 6 }), prev);
  assert.deepEqual(
    a.map((e) => e.eventKey),
    b.map((e) => e.eventKey),
  );
});

test('identical state => zero events', () => {
  const d = detail({});
  const events = svc.detectForAnime(d, prevFrom(d));
  assert.equal(events.length, 0);
});
