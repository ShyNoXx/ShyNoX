# Anime Tracker

A complete, production-ready **personal** anime tracking system.

Search anime, follow what you care about, and get a push notification the moment
a followed show gets a **new episode**, a **new season announcement**, a **new
season release**, or an **official release date**.

> Personal use only — not intended for the App Store.

The system has three parts:

| Part | Stack | Role |
|------|-------|------|
| **iOS app** (`ios/`) | Swift 6, SwiftUI, SwiftData, iOS 18+ | Browse / search / follow, receive push |
| **Backend** (`backend/`) | Node.js, TypeScript, Express, PostgreSQL | Poll AniList, detect changes, send push |
| **Database** | PostgreSQL | Devices, follows, state snapshots, history |

Data comes from the **AniList GraphQL API** behind a provider abstraction on
both the iOS and backend sides, so another source can be added later without
touching the rest of the app.

---

## Architecture

```
┌──────────────┐     AniList GraphQL      ┌──────────────────────────────┐
│   iOS App    │ ───── (browse/search) ──▶│        AniList API           │
│  SwiftUI +   │                          └──────────────────────────────┘
│  SwiftData   │                                        ▲
│              │   POST /device/register                │ poll every 30 min
│              │   POST /anime/follow      ┌────────────┴─────────────────┐
│              │ ────────────────────────▶│          Backend             │
│              │                           │  Controllers → Services →    │
│              │                           │  Repositories → PostgreSQL   │
│              │                           │  Scheduler → ChangeDetection │
│   APNs  ◀────┼───────────────────────────  → NotificationPipeline      │
└──────────────┘        push               └──────────────┬───────────────┘
                                                           │ APNs (token .p8)
                                                           ▼
                                                  Apple Push Network
```

**Backend layering (Clean Architecture):**

- **Controllers** (`src/controllers`) — HTTP request/response, validation.
- **Services** (`src/services`) — business logic: catalog, change detection,
  notification pipeline, push.
- **Repositories** (`src/repositories`) — all SQL / data access.
- **Providers** (`src/providers`) — the swappable anime data source abstraction.
- **Scheduler** (`src/scheduler`) — cron-driven polling with retry + overlap
  guards.

**iOS layering (MVVM + Clean Architecture):**

- **Features** — one folder per screen, each with a `View` + `@Observable`
  `ViewModel`.
- **Core/Network** — `AnimeProvider` protocol, `AniListProvider`,
  `BackendClient`, `ImageLoader`.
- **Core/Storage** — SwiftData models (`FollowedAnime`, `NotificationPreferences`).
- **Services** — `FollowManager`, `PushNotificationManager`.
- **DesignSystem** — theme tokens + reusable Netflix-style components.

---

## Change detection & notification guarantees

The heart of the system is `ChangeDetectionService`. Every poll it fetches live
detail for each followed anime and diffs it against the stored `anime_state`
snapshot, emitting events:

| Event | Trigger |
|-------|---------|
| `NEW_EPISODE` | aired episode count increased |
| `SEASON_ANNOUNCEMENT` | a new season label appeared or status became `NOT_YET_RELEASED` |
| `SEASON_RELEASE` | status transitioned to `RELEASING` |
| `RELEASE_DATE` | a concrete start date became known |

**No duplicate notifications, ever.** Each event has a deterministic
`eventKey`. Before sending, the `NotificationPipeline` atomically claims the
event by inserting into `notification_history` with a `UNIQUE (anime_id,
event_type, event_key)` constraint (`ON CONFLICT DO NOTHING`). If the row
already exists, the push is skipped. This survives restarts and overlapping
polls.

When you first follow an anime, the backend seeds its state snapshot from live
data, so the very next poll never fires spurious "new" notifications.

---

## API endpoints

All JSON. If `API_KEYS` is set, every route except `/health` requires an
`x-api-key` header.

| Method | Path | Description |
|--------|------|-------------|
| `GET`  | `/health` | DB + scheduler status (public) |
| `GET`  | `/anime/search?q=` | Search anime |
| `GET`  | `/anime/trending` | Trending |
| `GET`  | `/anime/popular` | Popular |
| `GET`  | `/anime/airing` | Currently airing |
| `GET`  | `/anime/:id` | Full detail |
| `GET`  | `/anime/following` | Followed list |
| `POST` | `/anime/follow` | `{ animeId, title?, posterUrl? }` |
| `POST` | `/anime/unfollow` | `{ animeId }` |
| `POST` | `/device/register` | `{ token, platform? }` |
| `POST` | `/device/unregister` | `{ token }` |
| `POST` | `/notifications/test` | `{ token?, title?, body?, animeId? }` |
| `GET`  | `/notifications/history` | Recent sent notifications |
| `GET`  | `/notifications/stats` | Device count + per-channel (APNs, Discord) status |
| `POST` | `/admin/poll` | Trigger a poll cycle now (testing) |

---

## Local development

### 1. Backend — quick start with Docker

```bash
cd /path/to/ShyNoX
docker compose up --build
```

This starts PostgreSQL and the API on `http://localhost:8080`, runs migrations
automatically, and (with `POLL_ON_STARTUP=true`) does one detection pass on
boot. APNs is off by default locally.

Verify:

```bash
curl http://localhost:8080/health
curl "http://localhost:8080/anime/trending"
```

### 2. Backend — run from source

```bash
cd backend
cp .env.example .env          # edit values
npm install
npm run dev                   # ts-node-dev, hot reload
# or:  npm run build && npm start
```

You need a PostgreSQL instance reachable via `DATABASE_URL` (or the discrete
`PG*` vars). Migrations run automatically on boot, or manually:

```bash
npm run build && npm run migrate
```

---

## Database setup

The schema is created by the forward-only migration runner
(`src/db/migrate.ts`) which applies every `migrations/*.sql` file once, tracked
in `schema_migrations`. It runs on every boot, so deploys are zero-touch.

Tables: `devices`, `followed_anime`, `anime_state`, `notification_history`
(plus `schema_migrations`). See `backend/migrations/0001_init.sql`.

To create a database manually:

```bash
createdb anime_tracker
psql anime_tracker -f backend/migrations/0001_init.sql   # or use npm run migrate
```

---

## APNs setup (push notifications)

This project uses **token-based** APNs auth (a `.p8` key) — no expiring
certificates.

1. In the [Apple Developer portal](https://developer.apple.com/account):
   - **Certificates, Identifiers & Profiles → Keys → +**
   - Enable **Apple Push Notifications service (APNs)**, create the key, and
     download the `AuthKey_XXXXXXXXXX.p8` (you can only download it once).
   - Note the **Key ID** and your **Team ID**.
2. Make sure your App ID (`com.example.AnimeTracker`, or your own) has the
   **Push Notifications** capability enabled.
3. Configure the backend env:
   ```bash
   APNS_ENABLED=true
   APNS_KEY_ID=XXXXXXXXXX
   APNS_TEAM_ID=YYYYYYYYYY
   APNS_BUNDLE_ID=com.example.AnimeTracker
   APNS_PRODUCTION=false        # false = sandbox (development builds)
   APNS_KEY_PATH=./secrets/AuthKey.p8
   ```
   On platforms without file mounts (e.g. Railway), instead base64-encode the
   key and set `APNS_KEY_CONTENT`:
   ```bash
   base64 -i AuthKey_XXXX.p8        # paste output into APNS_KEY_CONTENT
   ```
4. **Never commit the `.p8`** — it's git-ignored. Keep it in `backend/secrets/`
   locally or as a secret in your host.

> Sandbox vs production: development-signed builds (entitlement
> `aps-environment = development`) use the **sandbox** gateway
> (`APNS_PRODUCTION=false`). TestFlight/release builds use **production**.

Test it end to end after the app has registered a device:

```bash
curl -X POST http://localhost:8080/notifications/test \
  -H "Content-Type: application/json" \
  -d '{"title":"Anime Tracker","body":"Solo Leveling Episode 13 is now available."}'
```

---

## Discord notifications (no Apple Developer account required)

APNs needs a Mac to build/sign the app **and** a paid Apple Developer
account. If you have neither, you can still get real push notifications on
your phone through a **Discord webhook** — the backend posts each detected
event to a Discord channel, and Discord's mobile app delivers the native
push. It's free and works on any host.

Notification channels are pluggable: the `NotificationPipeline` fans every
event out to all *configured* channels (`NotificationChannel`), so APNs and
Discord can run together or independently. A channel is "configured" purely
based on its env vars.

1. In Discord: **Server Settings → Integrations → Webhooks → New Webhook**,
   pick the target channel, and **Copy Webhook URL**.
2. Configure the backend env:
   ```
   DISCORD_ENABLED=true
   DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/XXXX/YYYY
   DISCORD_USERNAME=Anime Tracker   # optional display name
   ```
3. Send a test (no device registration needed):
   ```bash
   curl -X POST http://localhost:8080/notifications/test \
     -H "Content-Type: application/json" \
     -d '{"title":"Anime Tracker","body":"Solo Leveling Episode 13 is now available.","animeId":151807}'
   ```
   The response reports a per-channel breakdown, e.g. `{ "discord": { "sent": 1, "failed": 0 } }`,
   and `GET /notifications/stats` lists every channel and whether it's configured.

Each notification is posted as a colour-coded embed (colour varies by event
type) that deep-links to the anime's AniList page. To turn Discord off,
unset `DISCORD_WEBHOOK_URL` or set `DISCORD_ENABLED=false`.

---

## Running the iOS app

The Xcode project is generated from `ios/AnimeTracker/project.yml` with
[XcodeGen](https://github.com/yonkshi/XcodeGen) — this keeps the repo free of a
noisy `.xcodeproj`.

```bash
brew install xcodegen
cd ios/AnimeTracker
xcodegen generate
open AnimeTracker.xcodeproj
```

Then:

1. Set your **Development Team** in `project.yml` (or in Xcode Signing &
   Capabilities) and a unique bundle id.
2. Add the **Push Notifications** capability (the entitlement is already in
   `Sources/App/AnimeTracker.entitlements`).
3. Point the app at your backend by editing `BackendBaseURL` (and optional
   `BackendAPIKey`) in `Sources/App/Info.plist`.
4. Run on a **real device** — the iOS Simulator cannot receive real APNs pushes.

Requirements: Xcode 16+, iOS 18+ device, Swift 6.

### App structure

- **Home** — search bar + Trending / Popular / Currently Airing rows.
- **Detail** — poster, status, next-episode info, Follow / Unfollow.
- **Following** — searchable grid of followed anime; long-press to remove.
- **Settings** — notification permission, backend connection, manual refresh,
  app version, send-test-notification.

Dark mode only, black background, red accent, large poster cards, disk + memory
image caching for smooth scrolling.

---

## Backend deployment (Railway)

1. Create a new Railway project and add the **PostgreSQL** plugin — Railway
   injects `DATABASE_URL` automatically.
2. Deploy this repo. Railway reads `railway.json` (or `railway.toml`) and builds
   `backend/Dockerfile`.
3. Set service variables:
   ```
   NODE_ENV=production
   PGSSL=true
   POLL_CRON=*/30 * * * *
   API_KEYS=<a long random value>
   APNS_ENABLED=true
   APNS_KEY_ID=...
   APNS_TEAM_ID=...
   APNS_BUNDLE_ID=com.example.AnimeTracker
   APNS_PRODUCTION=true
   APNS_KEY_CONTENT=<base64 of your AuthKey .p8>
   ```
4. The health check at `/health` is used for zero-downtime deploys; migrations
   run automatically on boot.

The same Dockerfile works on any container host (Fly.io, Render, a VPS, etc.).

---

## Push notification configuration (end to end)

1. App launches → user enables notifications in **Settings** → iOS asks APNs for
   a device token.
2. `AppDelegate` receives the token → `PushNotificationManager` →
   `POST /device/register` stores it in `devices`.
3. User follows an anime → `POST /anime/follow` → backend seeds `anime_state`.
4. Every 30 min the scheduler runs `NotificationPipeline`:
   detect changes → claim event in `notification_history` → APNs broadcast.
5. Tapping a notification opens the app to the relevant anime's detail screen
   (deep link via the `animeId` in the push payload).

Example notification copy produced by the engine:

- `Solo Leveling Episode 13 is now available.`
- `Frieren WINTER 2025 has been officially announced.`
- `Dandadan release date has been announced: October 3, 2025.`

---

## Security

- Input validation with Zod on every write endpoint.
- Rate limiting (120 req/min) via `express-rate-limit`.
- `helmet` security headers.
- Optional API-key auth (`x-api-key`).
- All secrets via environment variables; `.p8` keys git-ignored.
- Structured logging with `pino` (auth headers redacted).

---

## Project layout

```
ShyNoX/
├── README.md
├── docker-compose.yml
├── railway.json / railway.toml
├── backend/
│   ├── Dockerfile
│   ├── .env.example
│   ├── package.json  tsconfig.json
│   ├── migrations/0001_init.sql
│   └── src/
│       ├── index.ts  app.ts
│       ├── config/        # validated env
│       ├── controllers/   # HTTP layer
│       ├── services/      # business logic + change detection + push
│       ├── repositories/  # SQL data access
│       ├── providers/     # AnimeProvider abstraction + AniList
│       ├── scheduler/     # cron poller
│       ├── routes/  middleware/  db/  utils/  types/
└── ios/AnimeTracker/
    ├── project.yml        # XcodeGen spec
    └── Sources/
        ├── App/           # entry, AppDelegate, RootView
        ├── Core/          # Network, Storage, DI, Extensions
        ├── Features/      # Home, Detail, Following, Settings (MVVM)
        ├── Services/      # FollowManager, PushNotificationManager
        ├── DesignSystem/  # theme + components
        └── Models/        # domain models
```

---

## License

MIT — personal project.
