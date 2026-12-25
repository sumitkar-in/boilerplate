-- Which further company paid each payslip (null: the main one), stamped so moving a branch never rewrites history.
ALTER TABLE pr_payslips ADD COLUMN IF NOT EXISTS entity_id uuid;
UPDATE pr_payslips p SET entity_id = b.entity_id FROM branches b WHERE b.id = (p.inputs->>'branchId')::uuid AND p.entity_id IS NULL;
-- A tax deposit is made under one company's TAN.
ALTER TABLE pr_tds_challans ADD COLUMN IF NOT EXISTS entity_id uuid;
-- The main company's numbers stay in pr_settings; the PAN of a further one is on the company itself.
CREATE TABLE IF NOT EXISTS pr_company_tax (
  entity_id uuid PRIMARY KEY,
  tan varchar(10) NOT NULL
);
