-- core/org: which branches a user is limited to (ADR 0092). Applied to EVERY tenant schema.
-- Keep in sync with apps/api/src/core/database/schema/tenant-schema.ts.
-- A user with no rows is unrestricted; a user with rows sees and posts only to those branches, unless they hold
-- org:user-branches:update. user_id has no foreign key: users live in the core database.

CREATE TABLE IF NOT EXISTS org_user_branches (
  user_id uuid NOT NULL,
  branch_id uuid NOT NULL REFERENCES branches (id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, branch_id)
);

CREATE INDEX IF NOT EXISTS idx_org_user_branches_branch ON org_user_branches (branch_id);
