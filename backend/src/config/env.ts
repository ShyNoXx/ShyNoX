/**
 * Centralised, validated runtime configuration.
 *
 * All environment access funnels through this module so the rest of the codebase
 * works with a strongly-typed, validated config object instead of reading
 * `process.env` ad-hoc. Validation happens once at startup and fails fast.
 */
import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

loadDotenv();

/** Coerces common truthy/falsy string representations into a boolean. */
const booleanString = (defaultValue: boolean) =>
  z
    .string()
    .optional()
    .transform((value) => {
      if (value === undefined || value === '') return defaultValue;
      return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
    });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(8080),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  API_KEYS: z
    .string()
    .optional()
    .transform((value) =>
      (value ?? '')
        .split(',')
        .map((key) => key.trim())
        .filter(Boolean),
    ),

  // Database
  DATABASE_URL: z.string().optional(),
  PGHOST: z.string().default('localhost'),
  PGPORT: z.coerce.number().int().positive().default(5432),
  PGUSER: z.string().default('anime'),
  PGPASSWORD: z.string().default('anime'),
  PGDATABASE: z.string().default('anime_tracker'),
  PGSSL: booleanString(false),

  // AniList
  ANILIST_GRAPHQL_URL: z.string().url().default('https://graphql.anilist.co'),
  ANILIST_RATE_LIMIT_PER_MIN: z.coerce.number().int().positive().default(60),

  // Scheduler
  POLL_CRON: z.string().default('*/30 * * * *'),
  POLL_ON_STARTUP: booleanString(false),

  // APNs
  APNS_ENABLED: booleanString(true),
  APNS_KEY_ID: z.string().optional(),
  APNS_TEAM_ID: z.string().optional(),
  APNS_BUNDLE_ID: z.string().optional(),
  APNS_KEY_PATH: z.string().optional(),
  APNS_KEY_CONTENT: z.string().optional(),
  APNS_PRODUCTION: booleanString(false),

  // Discord (webhook-based notifications — no Apple account required)
  DISCORD_ENABLED: booleanString(true),
  DISCORD_WEBHOOK_URL: z.string().url().optional(),
  DISCORD_USERNAME: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // Surface a readable error and exit — we never want to boot half-configured.
  // eslint-disable-next-line no-console
  console.error(
    'Invalid environment configuration:\n',
    JSON.stringify(parsed.error.flatten().fieldErrors, null, 2),
  );
  process.exit(1);
}

const raw = parsed.data;

export const config = {
  env: raw.NODE_ENV,
  isProduction: raw.NODE_ENV === 'production',
  port: raw.PORT,
  logLevel: raw.LOG_LEVEL,
  apiKeys: raw.API_KEYS,

  database: {
    connectionString: raw.DATABASE_URL,
    host: raw.PGHOST,
    port: raw.PGPORT,
    user: raw.PGUSER,
    password: raw.PGPASSWORD,
    database: raw.PGDATABASE,
    ssl: raw.PGSSL,
  },

  anilist: {
    url: raw.ANILIST_GRAPHQL_URL,
    rateLimitPerMin: raw.ANILIST_RATE_LIMIT_PER_MIN,
  },

  scheduler: {
    pollCron: raw.POLL_CRON,
    pollOnStartup: raw.POLL_ON_STARTUP,
  },

  apns: {
    enabled: raw.APNS_ENABLED,
    keyId: raw.APNS_KEY_ID,
    teamId: raw.APNS_TEAM_ID,
    bundleId: raw.APNS_BUNDLE_ID,
    keyPath: raw.APNS_KEY_PATH,
    keyContent: raw.APNS_KEY_CONTENT,
    production: raw.APNS_PRODUCTION,
  },

  discord: {
    enabled: raw.DISCORD_ENABLED,
    webhookUrl: raw.DISCORD_WEBHOOK_URL,
    username: raw.DISCORD_USERNAME,
  },
} as const;

export type AppConfig = typeof config;
