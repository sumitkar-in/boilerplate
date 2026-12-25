-- A replacement bank account or code waits for a second person. Values are sealed, as in hr_identifiers.
CREATE TABLE IF NOT EXISTS hr_bank_changes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  proposed jsonb NOT NULL,
  status varchar(12) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','approved','rejected','replaced')),
  requested_by uuid,
  decided_by uuid,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_hr_bank_changes_pending
  ON hr_bank_changes (employee_id) WHERE status = 'pending';
