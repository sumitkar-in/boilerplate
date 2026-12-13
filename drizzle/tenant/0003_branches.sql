-- core/org: branches, referenced by id from inventory, HRMS and accounting (ADR 0089).
-- Applied to EVERY tenant schema. Keep in sync with apps/api/src/core/database/schema/tenant-schema.ts.
-- No other table has a foreign key to this one: module migrations apply independently, so each module
-- validates a branch id through BranchesService. Branches are deactivated, never deleted.

CREATE TABLE IF NOT EXISTS branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code varchar(32) NOT NULL,
  name varchar(255) NOT NULL,
  address text,
  tax_registration_ref varchar(64),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT branches_code_format CHECK (code ~ '^[A-Za-z0-9][A-Za-z0-9_-]*$')
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_branches_code_lower ON branches (lower(code));
