CREATE TABLE IF NOT EXISTS hr_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  kind varchar(16) NOT NULL CHECK (kind IN ('current','permanent')),
  line1 varchar(255) NOT NULL,
  line2 varchar(255),
  city varchar(128) NOT NULL,
  state varchar(128),
  postal_code varchar(16),
  country varchar(64) NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS hr_addresses_employee_kind_uq ON hr_addresses (employee_id, kind);
