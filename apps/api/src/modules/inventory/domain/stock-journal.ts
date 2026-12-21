import type { SystemLedgerRole } from '@boilerplate/contracts';

export type JournalDocType =
  | 'opening'
  | 'receipt'
  | 'issue'
  | 'consumption'
  | 'adjustment'
  | 'sales_return'
  | 'purchase_return';

export interface JournalLine {
  role: SystemLedgerRole;
  side: 'debit' | 'credit';
  minor: bigint;
}

/** Which ledger sits opposite the inventory ledger for each kind of stock document (ADR 0098). */
export const COUNTER_ROLE: Record<JournalDocType, SystemLedgerRole> = {
  opening: 'opening_balance',
  receipt: 'stock_received_not_billed',
  issue: 'cost_of_goods_sold',
  consumption: 'stock_consumption',
  adjustment: 'stock_adjustment',
  sales_return: 'cost_of_goods_sold',
  purchase_return: 'stock_received_not_billed',
};

/**
 * The journal for a stock document. `netValueMinor` is the sum of the document's value changes: positive
 * when stock value rose (debit inventory), negative when it fell (credit inventory). A reversal passes the
 * negated moves with the original document type, so its journal is the exact mirror. No change in value
 * means no journal.
 */
export function stockJournal(
  type: JournalDocType,
  netValueMinor: bigint,
): JournalLine[] {
  if (netValueMinor === 0n) return [];
  const up = netValueMinor > 0n;
  const minor = up ? netValueMinor : -netValueMinor;
  return [
    { role: 'inventory', side: up ? 'debit' : 'credit', minor },
    { role: COUNTER_ROLE[type], side: up ? 'credit' : 'debit', minor },
  ];
}
