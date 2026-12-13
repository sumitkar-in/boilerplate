-- Accounting module, tenant schema. T-170: chart of accounts (groups and ledgers).
-- Money columns, when later tasks add them, are bigint minor units plus a char(3) currency.

CREATE TABLE IF NOT EXISTS ac_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(255) NOT NULL,
  nature varchar(16) NOT NULL CHECK (nature IN ('asset', 'liability', 'equity', 'income', 'expense')),
  parent_id uuid REFERENCES ac_groups(id) ON DELETE RESTRICT,
  template_code varchar(64),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (parent_id IS NULL OR parent_id <> id)
);
-- Sibling names are unique; roots are compared with each other through the COALESCE sentinel.
CREATE UNIQUE INDEX IF NOT EXISTS ac_groups_sibling_name_uq
  ON ac_groups (COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS ac_groups_template_code_uq
  ON ac_groups (template_code) WHERE template_code IS NOT NULL;

CREATE TABLE IF NOT EXISTS ac_ledgers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(255) NOT NULL,
  code varchar(64) NOT NULL,
  nature varchar(16) NOT NULL CHECK (nature IN ('asset', 'liability', 'equity', 'income', 'expense')),
  group_id uuid NOT NULL REFERENCES ac_groups(id) ON DELETE RESTRICT,
  is_contra boolean NOT NULL DEFAULT false,
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ac_ledgers_code_uq ON ac_ledgers (lower(code));
CREATE INDEX IF NOT EXISTS ac_ledgers_group_idx ON ac_ledgers (group_id);
