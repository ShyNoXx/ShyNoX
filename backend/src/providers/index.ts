/**
 * Provider factory / registry.
 *
 * Central place to register providers. Swapping or adding a source is a
 * one-line change here; nothing else in the codebase references a concrete
 * provider class.
 */
import { AnimeProvider } from './AnimeProvider';
import { AniListProvider } from './anilist/AniListProvider';

const registry: Record<string, () => AnimeProvider> = {
  anilist: () => new AniListProvider(),
};

let active: AnimeProvider | null = null;

/** Returns the configured default provider (singleton). */
export function getProvider(name = 'anilist'): AnimeProvider {
  if (active && active.name === name) return active;
  const factory = registry[name];
  if (!factory) throw new Error(`Unknown anime provider: ${name}`);
  active = factory();
  return active;
}

export type { AnimeProvider };
