-- Which accounts and branch a document uses when it names none, and what printed vouchers carry.
ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS default_sales_ledger_id uuid REFERENCES ac_ledgers(id) ON DELETE SET NULL;
ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS default_purchase_ledger_id uuid REFERENCES ac_ledgers(id) ON DELETE SET NULL;
ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS default_cash_ledger_id uuid REFERENCES ac_ledgers(id) ON DELETE SET NULL;
ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS default_bank_ledger_id uuid REFERENCES ac_ledgers(id) ON DELETE SET NULL;
ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS default_branch_id uuid;
-- Refuses a voucher that would take cash or a bank account (other than an overdraft) below zero.
ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS block_negative_cash boolean NOT NULL DEFAULT false;
ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS print_title varchar(120);
ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS print_footer varchar(500);
ALTER TABLE ac_settings ADD COLUMN IF NOT EXISTS print_terms varchar(2000);
