/**
 * Unit tests for the Discord message builder + unconfigured-channel behaviour.
 * Run with: npm test
 */
import assert from 'node:assert';
import { test } from 'node:test';
import { NotificationPayload } from './NotificationChannel';
import { buildDiscordMessage, DiscordService } from './DiscordService';

const payload: NotificationPayload = {
  title: 'Solo Leveling',
  body: 'Episode 6 is now available!',
  animeId: 151807,
  eventType: 'NEW_EPISODE',
};

test('builds a single embed with title, body and AniList link', () => {
  const msg = buildDiscordMessage(payload);
  assert.equal(msg.embeds.length, 1);
  assert.equal(msg.embeds[0].title, 'Solo Leveling');
  assert.equal(msg.embeds[0].description, 'Episode 6 is now available!');
  assert.equal(msg.embeds[0].url, 'https://anilist.co/anime/151807');
  assert.equal(msg.embeds[0].color, 0x5865f2);
});

test('omits the link when animeId is the placeholder 0', () => {
  const msg = buildDiscordMessage({ ...payload, animeId: 0 });
  assert.equal(msg.embeds[0].url, undefined);
});

test('includes username override when provided', () => {
  assert.equal(buildDiscordMessage(payload, 'Tracker').username, 'Tracker');
  assert.equal(buildDiscordMessage(payload).username, undefined);
});

test('event type drives the embed colour', () => {
  assert.equal(buildDiscordMessage({ ...payload, eventType: 'SEASON_RELEASE' }).embeds[0].color, 0x57f287);
});

test('unconfigured channel reports a failure instead of throwing', async () => {
  const channel = new DiscordService(undefined);
  assert.equal(channel.isConfigured, false);
  const result = await channel.send(payload);
  assert.deepEqual(result, { sent: 0, failed: 1 });
});
