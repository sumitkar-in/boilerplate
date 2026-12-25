-- Who has been told their payslip is ready, so a retried job does not tell them twice.
CREATE TABLE IF NOT EXISTS pr_payslip_notices (
  payslip_id uuid PRIMARY KEY REFERENCES pr_payslips (id) ON DELETE CASCADE,
  sent_at timestamptz NOT NULL DEFAULT now()
);
