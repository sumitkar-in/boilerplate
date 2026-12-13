-- Cash flow statement: which part each balance sheet group belongs to. A null group inherits its parent's
-- class. Existing tenants get the default chart's classes (rules/presets/cash-flow-default.ts, version 1).
ALTER TABLE ac_groups ADD COLUMN IF NOT EXISTS cash_flow_class varchar(16)
  CHECK (cash_flow_class IS NULL OR cash_flow_class IN ('cash', 'operating', 'investing', 'financing'));

UPDATE ac_groups SET cash_flow_class = v.class
FROM (VALUES
  ('cash', 'cash'), ('bank', 'cash'),
  ('non-current-assets', 'investing'), ('deposits', 'investing'),
  ('capital', 'financing'), ('reserves', 'financing'), ('lt-borrowings', 'financing')
) AS v(code, class)
WHERE ac_groups.template_code = v.code AND ac_groups.cash_flow_class IS NULL;
