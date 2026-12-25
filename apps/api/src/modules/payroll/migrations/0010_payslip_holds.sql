-- A held payslip is left out of the payment file. The payslip and the journal do not change: the money is still
-- owed. Once released it is paid through one batch file, and only one.
CREATE TABLE IF NOT EXISTS pr_payslip_holds (
  payslip_id uuid PRIMARY KEY REFERENCES pr_payslips(id),
  reason varchar(500) NOT NULL,
  held_by uuid NOT NULL,
  held_at timestamptz NOT NULL DEFAULT now(),
  release_note varchar(500),
  released_by uuid,
  released_at timestamptz,
  payment_batch uuid
);
