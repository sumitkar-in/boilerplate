-- The employer's numbers, and the tax deposits that cover what was withheld from pay.
ALTER TABLE pr_settings ADD COLUMN IF NOT EXISTS employer_tan varchar(10);
ALTER TABLE pr_settings ADD COLUMN IF NOT EXISTS employer_pan varchar(10);
CREATE TABLE IF NOT EXISTS pr_tds_challans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bsr_code varchar(7) NOT NULL,
  serial varchar(5) NOT NULL,
  deposited_on date NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (bsr_code, deposited_on, serial)
);
-- How much of a deposit pays the tax withheld in which month.
CREATE TABLE IF NOT EXISTS pr_challan_allocations (
  challan_id uuid NOT NULL REFERENCES pr_tds_challans (id) ON DELETE CASCADE,
  month varchar(7) NOT NULL,
  amount_minor bigint NOT NULL CHECK (amount_minor > 0),
  currency char(3) NOT NULL,
  PRIMARY KEY (challan_id, month)
);
