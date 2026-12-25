-- Sign-in history (11.8): who got in or was turned away, from where. Unknown emails are not recorded.
CREATE TABLE IF NOT EXISTS login_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  -- Empty for platform sign-ins, and for attempts on a tenant the person does not belong to.
  tenant_id uuid REFERENCES tenants (id) ON DELETE CASCADE,
  outcome varchar(16) NOT NULL CHECK (outcome IN ('success', 'bad_password', 'bad_code', 'no_access')),
  ip varchar(64),
  user_agent varchar(200),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_login_events_user ON login_events (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_login_events_tenant ON login_events (tenant_id, created_at DESC);
