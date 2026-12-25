-- Outbound webhooks (13.10).
CREATE TABLE IF NOT EXISTS nt_webhook_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  url varchar(500) NOT NULL,
  events jsonb NOT NULL,
  -- Sealed, not hashed: each delivery is signed with it.
  secret_enc text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  -- Deliveries in a row that have failed for good.
  failures integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS nt_webhook_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL REFERENCES nt_webhook_subscriptions(id) ON DELETE CASCADE,
  event_id uuid NOT NULL,
  event_type varchar(80) NOT NULL,
  payload jsonb NOT NULL,
  status varchar(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'delivered', 'failed')),
  attempts integer NOT NULL DEFAULT 0,
  last_error varchar(300),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subscription_id, event_id)
);
CREATE INDEX IF NOT EXISTS idx_nt_webhook_deliveries_recent
  ON nt_webhook_deliveries (subscription_id, created_at DESC);
