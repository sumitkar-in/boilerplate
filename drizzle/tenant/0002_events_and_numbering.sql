-- Platform tables applied to EVERY tenant schema (tenant_<slug>).
-- Keep in sync with apps/api/src/core/database/schema/tenant-schema.ts.
-- core/events: transactional outbox + per-handler inbox. core/numbering: gapless document series.

CREATE TABLE IF NOT EXISTS event_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type varchar(128) NOT NULL,
  event_version integer NOT NULL DEFAULT 1,
  payload jsonb NOT NULL,
  actor_id uuid,
  status varchar(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'dispatched', 'dead')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz,
  last_error varchar(500),
  created_at timestamptz NOT NULL DEFAULT now(),
  dispatched_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_event_outbox_pending
  ON event_outbox (next_attempt_at) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS event_inbox (
  event_id uuid NOT NULL REFERENCES event_outbox(id) ON DELETE CASCADE,
  handler varchar(128) NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, handler)
);

CREATE TABLE IF NOT EXISTS number_series (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  series_key varchar(64) NOT NULL,
  period_key varchar(16) NOT NULL DEFAULT '',
  last_number bigint NOT NULL DEFAULT 0,
  prefix varchar(32) NOT NULL DEFAULT '',
  padding integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (series_key, period_key)
);
