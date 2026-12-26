-- The skill category a person's minimum wage is checked against.
ALTER TABLE pr_assignments ADD COLUMN IF NOT EXISTS wage_category varchar(16);
