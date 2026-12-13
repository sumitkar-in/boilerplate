-- R-1 to R-3: tax policy moves out of code. The rounding mode, the credit treatment per rate class and the
-- ledger each tax component posts to are tenant data. Their defaults are declared once, in the tax preset.

-- R-1. Null means "use the preset's rounding mode"; the default is not repeated here.
ALTER TABLE ac_tax_settings
  ADD COLUMN IF NOT EXISTS rounding_mode varchar(16)
  CHECK (rounding_mode IN ('HALF_UP', 'HALF_EVEN', 'HALF_DOWN', 'UP', 'DOWN', 'CEILING', 'FLOOR'));
-- What each posted tax line was calculated with. Null on lines posted before this migration.
ALTER TABLE ac_tax_lines ADD COLUMN IF NOT EXISTS rounding_mode varchar(16);

-- R-2. Whether input tax on a rate class can be claimed. Partial credit needs a split row per component
-- (ac_tax_lines is unique per voucher, item and component), so v1 is all or nothing.
CREATE TABLE IF NOT EXISTS ac_tax_credit_rules (
  rate_class varchar(16) PRIMARY KEY,
  treatment varchar(12) NOT NULL CHECK (treatment IN ('recoverable', 'blocked')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- R-3. Where each component's tax is posted: output tax to a payable ledger, claimable input tax to a
-- receivable ledger, blocked input tax to an expense ledger. A tax line's ledger is never an item's ledger.
CREATE TABLE IF NOT EXISTS ac_tax_ledger_map (
  direction varchar(8) NOT NULL CHECK (direction IN ('output', 'input')),
  component varchar(24) NOT NULL,
  treatment varchar(12) NOT NULL CHECK (treatment IN ('payable', 'recoverable', 'blocked')),
  ledger_id uuid NOT NULL REFERENCES ac_ledgers(id) ON DELETE RESTRICT,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (direction, component, treatment),
  CHECK ((direction = 'output' AND treatment = 'payable') OR (direction = 'input' AND treatment <> 'payable'))
);

-- One-time carry-over: books that already posted tax keep posting to the ledgers they used (the old
-- TAXOUT-<component> and TAXIN-<component> convention). After this the map is the only source.
INSERT INTO ac_tax_ledger_map (direction, component, treatment, ledger_id)
SELECT 'output', lower(substr(code, 8)), 'payable', id FROM ac_ledgers WHERE code ILIKE 'TAXOUT-%'
ON CONFLICT DO NOTHING;
INSERT INTO ac_tax_ledger_map (direction, component, treatment, ledger_id)
SELECT 'input', lower(substr(code, 7)), 'recoverable', id FROM ac_ledgers WHERE code ILIKE 'TAXIN-%'
ON CONFLICT DO NOTHING;
