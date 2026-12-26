-- Which sales documents a commission has already been paid on.
CREATE TABLE IF NOT EXISTS pr_commission_items (
  ref varchar(80) PRIMARY KEY,
  employee_id uuid NOT NULL,
  batch_id uuid NOT NULL,
  base_minor bigint NOT NULL,
  amount_minor bigint NOT NULL,
  currency char(3) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
