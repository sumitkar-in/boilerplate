-- A held payslip is left out of the payment file. The payslip and the journal do not change: the money is still
-- owed. Once released it is paid through one batch file, and only one.
CREATE TABLE IF NOT EXISTS pr_payslip_holds (
  payslip_id uuid PRIMARY KEY REFERENCES pr_payslips(id),
  reason varchar(500) NOT NULL,
  held_by uuid NOT NULL,
  held_at timestamptz NOT NULL DEFAULT now(),
  release_note varchar(500),
  released_by uuid,
  released_at timestamptz
);

-- Every payslip put into a bank file. The primary key is what makes a person payable once; a file that failed or
-- expired is built again from its batch.
CREATE TABLE IF NOT EXISTS pr_payment_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL REFERENCES pr_runs(id),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS pr_payment_items (
  payslip_id uuid PRIMARY KEY REFERENCES pr_payslips(id),
  batch_id uuid NOT NULL REFERENCES pr_payment_batches(id)
);
