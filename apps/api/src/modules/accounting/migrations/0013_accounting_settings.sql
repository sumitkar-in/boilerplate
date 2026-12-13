-- R-4 and R-10: where each party's own ledger goes, and which ledger plays each system role, are tenant
-- settings, not code. Installing the default chart fills them (and never overwrites a tenant's choice).
CREATE TABLE ac_party_settings (
  kind varchar(16) PRIMARY KEY CHECK (kind IN ('receivable', 'payable')),
  control_group_id uuid NOT NULL REFERENCES ac_groups (id),
  code_template varchar(32) NOT NULL CHECK (code_template LIKE '%{code}%'),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ac_system_ledgers (
  role varchar(32) PRIMARY KEY
    CHECK (role IN ('round_off', 'suspense', 'opening_balance', 'retained_earnings', 'fx_realised', 'fx_unrealised')),
  ledger_id uuid NOT NULL REFERENCES ac_ledgers (id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Existing tenants: carry over what the default chart installed. Nothing is renamed; the code template only
-- applies to parties created after this.
INSERT INTO ac_party_settings (kind, control_group_id, code_template)
SELECT 'receivable', g.id, 'R-{code}' FROM ac_groups g WHERE g.template_code = 'trade-receivables'
UNION ALL
SELECT 'payable', g.id, 'P-{code}' FROM ac_groups g WHERE g.template_code = 'trade-payables';

INSERT INTO ac_system_ledgers (role, ledger_id)
SELECT v.role, l.id
FROM (VALUES
  ('round_off', 'SYS-ROUND-OFF'),
  ('suspense', 'SYS-SUSPENSE'),
  ('opening_balance', 'SYS-OPENING-BALANCE'),
  ('retained_earnings', 'SYS-RETAINED-EARNINGS'),
  ('fx_realised', 'SYS-FX-REALISED'),
  ('fx_unrealised', 'SYS-FX-UNREALISED')
) AS v(role, code)
JOIN ac_ledgers l ON lower(l.code) = lower(v.code) AND l.is_system = true;
