-- 0008 narrowed this to ten characters, too short for 'reimbursement'.
ALTER TABLE pr_adjustments ALTER COLUMN kind TYPE varchar(16);
-- What produced an adjustment, so a replayed decision or a double click cannot pay twice.
ALTER TABLE pr_adjustments ADD COLUMN IF NOT EXISTS source varchar(16);
ALTER TABLE pr_adjustments ADD COLUMN IF NOT EXISTS source_id varchar(96);
CREATE UNIQUE INDEX IF NOT EXISTS uq_pr_adjustments_source ON pr_adjustments (source, source_id) WHERE source IS NOT NULL;

ALTER TABLE pr_settings ADD COLUMN IF NOT EXISTS advance_ledger_id uuid;
ALTER TABLE pr_settings ADD COLUMN IF NOT EXISTS advance_max_instalments integer NOT NULL DEFAULT 12
  CHECK (advance_max_instalments BETWEEN 1 AND 60);

CREATE TABLE IF NOT EXISTS pr_claim_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(120) NOT NULL,
  expense_ledger_id uuid NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_pr_claim_categories_name ON pr_claim_categories (lower(name));

-- What an employee asks for: money back, or pay in advance. Approval turns it into adjustments.
CREATE TABLE IF NOT EXISTS pr_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  kind varchar(16) NOT NULL CHECK (kind IN ('reimbursement','advance')),
  category_id uuid,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL,
  reason varchar(500) NOT NULL,
  instalments integer NOT NULL DEFAULT 1,
  document_id uuid,
  status varchar(10) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected','withdrawn','paid')),
  voucher_id uuid,
  paid_by uuid,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_pr_claims_employee ON pr_claims (employee_id, created_at);
