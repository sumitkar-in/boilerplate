-- What each person has been told, one row per person per event, and how they want to be told.
CREATE TABLE IF NOT EXISTS nt_inbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  event_id uuid NOT NULL,
  type varchar(60) NOT NULL,
  title varchar(300) NOT NULL,
  body text NOT NULL DEFAULT '',
  link varchar(300) NOT NULL,
  -- False when the person turned in-app off: the row still stops a second send.
  shown boolean NOT NULL DEFAULT true,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_nt_inbox_user ON nt_inbox (user_id, created_at DESC);

-- Only what differs from the defaults is stored.
CREATE TABLE IF NOT EXISTS nt_preferences (
  user_id uuid NOT NULL,
  type varchar(60) NOT NULL,
  channel varchar(20) NOT NULL,
  enabled boolean NOT NULL,
  PRIMARY KEY (user_id, type, channel)
);
