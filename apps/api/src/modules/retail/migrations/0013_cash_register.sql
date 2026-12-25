CREATE TABLE IF NOT EXISTS retail_register_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  till varchar(64) NOT NULL,
  branch_id uuid,
  mode_id uuid NOT NULL REFERENCES retail_payment_modes (id),
  currency char(3) NOT NULL,
  opening_minor bigint NOT NULL CHECK (opening_minor >= 0),
  opened_by uuid NOT NULL,
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_by uuid,
  closed_at timestamptz,
  expected_minor bigint,
  counted_minor bigint,
  difference_voucher_id uuid,
  note varchar(500)
);
-- One open drawer per cashier, and one cashier per till.
CREATE UNIQUE INDEX IF NOT EXISTS uq_retail_register_user ON retail_register_sessions (opened_by) WHERE closed_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_retail_register_till ON retail_register_sessions
  (coalesce(branch_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(till)) WHERE closed_at IS NULL;
CREATE TABLE IF NOT EXISTS retail_register_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES retail_register_sessions (id),
  direction varchar(3) NOT NULL CHECK (direction IN ('in', 'out')),
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  ledger_id uuid NOT NULL,
  reason varchar(255) NOT NULL,
  voucher_id uuid NOT NULL,
  idempotency_key varchar(100) NOT NULL UNIQUE,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE retail_bills ADD COLUMN register_session_id uuid;
ALTER TABLE retail_bills ADD COLUMN return_session_id uuid;
ALTER TABLE retail_returns ADD COLUMN register_session_id uuid;
ALTER TABLE retail_advances ADD COLUMN register_session_id uuid;
ALTER TABLE retail_settings ADD COLUMN require_register boolean NOT NULL DEFAULT false;
ALTER TABLE retail_settings ADD COLUMN cash_difference_ledger_id uuid;
