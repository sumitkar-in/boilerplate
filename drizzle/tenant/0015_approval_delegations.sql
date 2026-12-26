-- Standing in for an approver (ADR 0142). Rows are never deleted: ending one early sets revoked_at.
CREATE TABLE IF NOT EXISTS approval_delegations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_user uuid NOT NULL,
  to_user uuid NOT NULL CHECK (to_user <> from_user),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS approval_delegations_to_idx ON approval_delegations (to_user, ends_at);
ALTER TABLE approval_actions ADD COLUMN IF NOT EXISTS on_behalf_of uuid;
