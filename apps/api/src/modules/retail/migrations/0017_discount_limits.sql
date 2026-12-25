ALTER TABLE retail_settings ADD COLUMN member_discount_limit_bp integer
  CHECK (member_discount_limit_bp BETWEEN 0 AND 10000);
ALTER TABLE retail_settings ADD COLUMN admin_discount_limit_bp integer
  CHECK (admin_discount_limit_bp BETWEEN 0 AND 10000);
ALTER TABLE retail_settings ADD COLUMN discount_approval_minutes integer NOT NULL DEFAULT 30;
CREATE TABLE IF NOT EXISTS retail_discount_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_hash varchar(64) NOT NULL,
  discount_bp integer NOT NULL,
  total_minor bigint NOT NULL,
  currency char(3) NOT NULL,
  requested_by uuid NOT NULL,
  approved_by uuid,
  expires_at timestamptz,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_retail_discount_approvals_open
  ON retail_discount_approvals (requested_by, bill_hash) WHERE used_at IS NULL;
