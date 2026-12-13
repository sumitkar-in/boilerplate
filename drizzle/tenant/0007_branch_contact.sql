-- Where a branch is, how to reach it and who runs it, for the branch list and documents.
ALTER TABLE branches ADD COLUMN IF NOT EXISTS branch_type varchar(16) NOT NULL DEFAULT 'branch'
  CHECK (branch_type IN ('head_office', 'branch'));
ALTER TABLE branches ADD COLUMN IF NOT EXISTS city varchar(120);
ALTER TABLE branches ADD COLUMN IF NOT EXISTS state varchar(120);
ALTER TABLE branches ADD COLUMN IF NOT EXISTS pin_code varchar(16);
ALTER TABLE branches ADD COLUMN IF NOT EXISTS phone varchar(32);
ALTER TABLE branches ADD COLUMN IF NOT EXISTS email varchar(255);
ALTER TABLE branches ADD COLUMN IF NOT EXISTS manager_name varchar(255);
-- One head office per tenant.
CREATE UNIQUE INDEX IF NOT EXISTS uq_branches_head_office ON branches (branch_type) WHERE branch_type = 'head_office';
