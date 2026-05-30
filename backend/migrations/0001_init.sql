-- ─────────────────────────────────────────────────────────────
-- Anime Tracker — initial schema
-- ─────────────────────────────────────────────────────────────

-- Registered iOS devices (APNs tokens). No user accounts exist; a device IS the
-- identity. Tokens are unique so re-registration updates the existing row.
CREATE TABLE devices (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    token       TEXT        NOT NULL UNIQUE,
    platform    TEXT        NOT NULL DEFAULT 'ios',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Anime the user follows. Because there are no accounts, the follow list is
-- global to this personal deployment. `anime_id` is the AniList media id.
CREATE TABLE followed_anime (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    anime_id    INTEGER     NOT NULL UNIQUE,
    title       TEXT        NOT NULL,
    poster_url  TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Snapshot of the last-known state per followed anime. The change-detection
-- engine diffs live AniList data against this row to decide what's new.
CREATE TABLE anime_state (
    anime_id           INTEGER     PRIMARY KEY
                        REFERENCES followed_anime (anime_id) ON DELETE CASCADE,
    last_episode       INTEGER,            -- highest aired episode seen
    last_status        TEXT,               -- AniList media status enum
    last_release_date  DATE,               -- known start/release date
    last_season        TEXT,               -- e.g. "WINTER 2025"
    raw_snapshot       JSONB,              -- full last payload for debugging
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Append-only log of every notification dispatched. Used for de-duplication
-- (never send the same event twice) and for the audit/history endpoints.
CREATE TABLE notification_history (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    anime_id     INTEGER     NOT NULL,
    event_type   TEXT        NOT NULL,     -- NEW_EPISODE | SEASON_ANNOUNCEMENT | SEASON_RELEASE | RELEASE_DATE
    event_key    TEXT        NOT NULL,     -- stable idempotency key per event instance
    title        TEXT        NOT NULL,
    body         TEXT        NOT NULL,
    sent_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    -- One notification per unique (anime, event-instance). This UNIQUE
    -- constraint is the hard guarantee against duplicate notifications.
    CONSTRAINT uq_notification_event UNIQUE (anime_id, event_type, event_key)
);

CREATE INDEX idx_notification_history_anime ON notification_history (anime_id);
CREATE INDEX idx_notification_history_sent_at ON notification_history (sent_at DESC);
