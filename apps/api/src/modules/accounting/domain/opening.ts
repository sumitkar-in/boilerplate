import type { DraftLine } from './voucher';

/** The source a party's opening voucher is stamped with, so it can be found and told apart from trading. */
export const OPENING_SOURCE = 'accounting.party-opening';

export const OPENING_SIDES = ['receivable', 'payable'] as const;
export type OpeningSide = (typeof OPENING_SIDES)[number];
/** `owed` is the usual balance (the customer owes us, we owe the vendor) and becomes a bill; `advance` is the other way round. */
export const OPENING_BALANCES = ['owed', 'advance'] as const;
export type OpeningBalance = (typeof OPENING_BALANCES)[number];

/** A broken opening-balance rule; the service maps it to 400. */
export class OpeningRuleError extends Error {}

/**
 * The balances of a party as at the start of the books, against the opening-balance system ledger. An owed
 * balance carries a bill so ageing and settlement include it; an advance is the other way round and has none.
 */
export function openingLines(a: {
  partyLedgerId: string;
  openingLedgerId: string;
  side: OpeningSide;
  balance: OpeningBalance;
  minor: bigint;
  billNo?: string;
  dueDate?: string;
}): DraftLine[] {
  if (a.minor <= 0n) throw new OpeningRuleError('The amount must be positive');
  if (a.balance === 'advance' && (a.billNo || a.dueDate)) {
    throw new OpeningRuleError(
      'An advance has no bill: leave out billNo and dueDate',
    );
  }
  if (a.side === 'payable' && a.balance === 'owed' && !a.billNo) {
    throw new OpeningRuleError(
      "billNo (the vendor's invoice number) is required for an amount owed to a vendor",
    );
  }
  const owed = a.balance === 'owed';
  const partyDebit = (a.side === 'receivable') === owed;
  const bill = owed
    ? {
        bill: {
          ...(a.billNo ? { billNo: a.billNo } : {}),
          ...(a.dueDate ? { dueDate: a.dueDate } : {}),
        },
      }
    : {};
  return [
    {
      ledgerId: a.partyLedgerId,
      side: partyDebit ? 'debit' : 'credit',
      minor: a.minor,
      ...bill,
    },
    {
      ledgerId: a.openingLedgerId,
      side: partyDebit ? 'credit' : 'debit',
      minor: a.minor,
    },
  ];
}

/**
 * Opening balances come before trading: the date must be on or before the first voucher that is not an opening
 * one. Opening vouchers do not count, so any number of parties can each take an opening balance.
 */
export function assertOpeningDate(
  openingDate: string,
  firstTradingDate: string | null,
): void {
  if (firstTradingDate !== null && openingDate > firstTradingDate) {
    throw new OpeningRuleError(
      `An opening balance must be dated on or before the first transaction (${firstTradingDate})`,
    );
  }
}
