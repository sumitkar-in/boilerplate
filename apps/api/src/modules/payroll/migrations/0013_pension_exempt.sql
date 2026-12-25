-- Someone outside the pension scheme: the employer's whole provident fund share goes to their account.
ALTER TABLE pr_assignments ADD COLUMN IF NOT EXISTS pension_exempt boolean NOT NULL DEFAULT false;
