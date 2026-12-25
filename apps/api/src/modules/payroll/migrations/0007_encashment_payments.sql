-- One row for each leave encashment paid: the ledger entry can be paid only once.
CREATE TABLE IF NOT EXISTS pr_encashment_payments (
  leave_entry_id uuid PRIMARY KEY,
  run_id uuid NOT NULL REFERENCES pr_runs(id),
  employee_id uuid NOT NULL,
  units integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
