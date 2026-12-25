-- How a leave type accrues and what survives the year end. Dated: a change applies from effective_from and never
-- rewrites what was already posted.
CREATE TABLE IF NOT EXISTS hr_leave_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  leave_type_id uuid NOT NULL REFERENCES hr_leave_types (id),
  effective_from date NOT NULL,
  accrual varchar(8) NOT NULL CHECK (accrual IN ('monthly','yearly')),
  annual_units integer NOT NULL CHECK (annual_units >= 0),
  -- Part periods are rounded to a multiple of this (500 = half a day).
  rounding_units integer NOT NULL DEFAULT 500 CHECK (rounding_units > 0),
  carry_forward_max_units integer NOT NULL DEFAULT 0 CHECK (carry_forward_max_units >= 0),
  -- Months into the new year after which unused carried leave lapses; empty means never.
  carry_forward_expiry_months integer CHECK (carry_forward_expiry_months BETWEEN 1 AND 11),
  encash_max_units integer NOT NULL DEFAULT 0 CHECK (encash_max_units >= 0),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS hr_leave_policies_type_from_uq ON hr_leave_policies (leave_type_id, effective_from);
