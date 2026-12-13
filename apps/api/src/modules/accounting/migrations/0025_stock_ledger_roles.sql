-- ADR 0098 (INV-4): stock journals need five more system ledger roles. Existing tenants get the ledgers by
-- installing the default chart again (it adds what is missing and never overwrites a mapping).
ALTER TABLE ac_system_ledgers DROP CONSTRAINT IF EXISTS ac_system_ledgers_role_check;
ALTER TABLE ac_system_ledgers ADD CONSTRAINT ac_system_ledgers_role_check
  CHECK (role IN ('round_off', 'suspense', 'opening_balance', 'retained_earnings', 'fx_realised', 'fx_unrealised',
    'inventory', 'stock_received_not_billed', 'cost_of_goods_sold', 'stock_consumption', 'stock_adjustment'));
