-- ADR 0145: open foreign bills are revalued at a period end against their own ledger, never the party's.
ALTER TABLE ac_system_ledgers DROP CONSTRAINT IF EXISTS ac_system_ledgers_role_check;
ALTER TABLE ac_system_ledgers ADD CONSTRAINT ac_system_ledgers_role_check
  CHECK (role IN ('round_off', 'suspense', 'opening_balance', 'retained_earnings', 'fx_realised', 'fx_unrealised',
    'fx_revaluation', 'inventory', 'stock_received_not_billed', 'cost_of_goods_sold', 'stock_consumption',
    'stock_adjustment', 'stock_in_transit'));
