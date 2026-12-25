-- A benefit in kind for one employee and month. Its value less what was recovered is taxed; no money is paid.
CREATE TABLE IF NOT EXISTS pr_perquisites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL,
  month varchar(7) NOT NULL,
  kind varchar(16) NOT NULL,
  description varchar(200),
  value_minor bigint NOT NULL CHECK (value_minor > 0),
  recovered_minor bigint NOT NULL DEFAULT 0 CHECK (recovered_minor >= 0),
  currency char(3) NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (recovered_minor <= value_minor),
  UNIQUE (employee_id, month, kind)
);
