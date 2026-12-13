-- ADR 0091: an optional branch on the voucher header, for branch-wise reports later.
-- Nullable and with NO foreign key: branches live in core (ADR 0089) and module migrations apply
-- independently, so PostingService validates the id through BranchesService. Vouchers are append-only and
-- cannot be backfilled, so existing vouchers keep a NULL branch. Adding a column does not touch the
-- immutability triggers.
ALTER TABLE ac_vouchers ADD COLUMN IF NOT EXISTS branch_id uuid;
CREATE INDEX IF NOT EXISTS ac_vouchers_branch_idx ON ac_vouchers (branch_id, voucher_date) WHERE branch_id IS NOT NULL;
