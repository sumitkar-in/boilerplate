-- Rent and an earlier employer's figures are accepted or not like any other claim.
ALTER TABLE pr_declarations ADD COLUMN IF NOT EXISTS approved_previous_income_minor bigint
  CHECK (approved_previous_income_minor >= 0);
ALTER TABLE pr_declarations ADD COLUMN IF NOT EXISTS approved_previous_tds_minor bigint
  CHECK (approved_previous_tds_minor >= 0);
ALTER TABLE pr_rent_periods ADD COLUMN IF NOT EXISTS approved_rent_minor bigint
  CHECK (approved_rent_minor >= 0);
-- Rent relief finds the allowance by this tag, which components installed earlier do not carry.
UPDATE pr_components SET tags = array_append(tags, 'hra')
  WHERE code = 'HRA' AND kind = 'earning' AND NOT ('hra' = ANY(tags));
