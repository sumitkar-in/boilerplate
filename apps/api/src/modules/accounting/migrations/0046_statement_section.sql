-- Where an income or expense group is shown in the profit and loss statement; a child inherits its parent's.
ALTER TABLE ac_groups ADD COLUMN IF NOT EXISTS statement_section varchar(24)
  CHECK (statement_section IS NULL OR statement_section IN
    ('revenue', 'cost_of_sales', 'operating_expense', 'other_income', 'finance_cost', 'tax'));
-- Tenants that already installed the default chart get the same placement a new one does.
UPDATE ac_groups SET statement_section = v.section
FROM (VALUES
  ('revenue', 'revenue'), ('direct-income', 'revenue'), ('indirect-income', 'other_income'),
  ('cost-of-sales', 'cost_of_sales'), ('operating-expenses', 'operating_expense'),
  ('finance-costs', 'finance_cost'), ('depreciation', 'operating_expense'), ('income-tax', 'tax')
) AS v(code, section)
WHERE ac_groups.template_code = v.code AND ac_groups.statement_section IS NULL;
