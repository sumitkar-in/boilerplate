import { MAX_DB_MINOR } from '../../../core/money';
import type { AccountNature } from '@boilerplate/contracts';
import type { DraftLine } from './voucher';

/** A broken invoice or expense rule; the service maps it to 400. */
export class InvoiceRuleError extends Error {}

export const MAX_ITEMS = 100;

export interface ItemInput {
  ledgerId: string;
  /** Positive integer minor units. */
  minor: bigint;
  narration?: string;
  /** The whole item goes to this cost centre (the posted amount, after any tax is taken out). */
  costCentreId?: string;
  /** Or a split between several, adding up to the amount. */
  costCentres?: Array<{ costCentreId: string; minor: bigint }>;
}

export type DocumentKind =
  'sales' | 'sales_return' | 'purchase' | 'purchase_return' | 'expense';

/** Natures an item ledger may have, per document: what an invoice or expense can credit or debit. */
export const ITEM_NATURES: Record<DocumentKind, readonly AccountNature[]> = {
  sales: ['income'],
  sales_return: ['income'],
  // A purchase can be an expense, or stock and equipment (an asset).
  purchase: ['expense', 'asset'],
  purchase_return: ['expense', 'asset'],
  expense: ['expense'],
};

/** The ledger an expense is paid from: cash or bank. */
export const PAID_FROM_NATURES: readonly AccountNature[] = ['asset'];

export function assertNature(
  role: string,
  nature: string,
  allowed: readonly AccountNature[],
): void {
  if (!(allowed as readonly string[]).includes(nature)) {
    throw new InvoiceRuleError(
      `${role} must be a ${allowed.join(' or ')} ledger, not ${nature}`,
    );
  }
}

/** Sum of the items, exact. 1..100 items, each positive, the total within the database range. */
export function sumItems(items: readonly ItemInput[]): bigint {
  if (items.length < 1)
    throw new InvoiceRuleError('At least one item is required');
  if (items.length > MAX_ITEMS) {
    throw new InvoiceRuleError(`At most ${MAX_ITEMS} items are allowed`);
  }
  let total = 0n;
  items.forEach((it, i) => {
    if (it.minor <= 0n) {
      throw new InvoiceRuleError(`Item ${i + 1}: the amount must be positive`);
    }
    total += it.minor;
  });
  if (total > MAX_DB_MINOR) {
    throw new InvoiceRuleError('The invoice total is too large');
  }
  return total;
}

/** Tax entries are positive amounts too; a zero-rated component has no voucher line, so it is not listed. */
function sumTax(tax: readonly ItemInput[] = []): bigint {
  let total = 0n;
  for (const t of tax) {
    if (t.minor <= 0n)
      throw new InvoiceRuleError('A tax amount must be positive');
    total += t.minor;
  }
  return total;
}

/** Rounds a document to whole units of its currency (a rupee): where the difference goes, and that unit. */
export interface RoundOff {
  ledgerId: string;
  unitMinor: bigint;
}

/** What rounding to the nearest unit adds to a total (or takes off it), the half going up. */
export const roundingOf = (total: bigint, unitMinor: bigint): bigint =>
  ((total * 2n + unitMinor) / (unitMinor * 2n)) * unitMinor - total;

/** The voucher line for a rounding difference; `side` is where it goes when the total was rounded up. */
const roundOffLine = (
  r: RoundOff | undefined,
  difference: bigint,
  side: 'debit' | 'credit',
): DraftLine[] =>
  !r || difference === 0n
    ? []
    : [
        {
          ledgerId: r.ledgerId,
          side: difference > 0n ? side : side === 'debit' ? 'credit' : 'debit',
          minor: difference > 0n ? difference : -difference,
        },
      ];

const lineOf = (it: ItemInput, side: 'debit' | 'credit'): DraftLine => ({
  ledgerId: it.ledgerId,
  side,
  minor: it.minor,
  ...(it.narration ? { narration: it.narration } : {}),
  ...(it.costCentres
    ? { costCentres: it.costCentres }
    : it.costCentreId
      ? { costCentres: [{ costCentreId: it.costCentreId, minor: it.minor }] }
      : {}),
});

/**
 * Sales invoice: the party's receivable ledger is debited with the total and carries the bill; each item
 * credits an income ledger. The bill number is the voucher number (gapless), so none is passed.
 */
export function salesInvoiceLines(a: {
  partyLedgerId: string;
  items: readonly ItemInput[];
  /** Output tax, one entry per ledger: credited, and included in the party's total. */
  tax?: readonly ItemInput[];
  dueDate?: string;
  roundOff?: RoundOff;
}): DraftLine[] {
  const total = sumItems(a.items) + sumTax(a.tax);
  const rounding = a.roundOff ? roundingOf(total, a.roundOff.unitMinor) : 0n;
  return [
    {
      ledgerId: a.partyLedgerId,
      side: 'debit',
      minor: total + rounding,
      bill: a.dueDate ? { dueDate: a.dueDate } : {},
    },
    ...a.items.map((it) => lineOf(it, 'credit')),
    ...(a.tax ?? []).map((it) => lineOf(it, 'credit')),
    ...roundOffLine(a.roundOff, rounding, 'credit'),
  ];
}

/**
 * Sales return (credit note): each item debits an income ledger and output tax is debited; the party's
 * receivable ledger is credited with the total as an unallocated settlement (no bill is created).
 */
export function salesReturnLines(a: {
  partyLedgerId: string;
  items: readonly ItemInput[];
  /** Output tax, one entry per ledger: debited, and included in the party's credit total. */
  tax?: readonly ItemInput[];
}): DraftLine[] {
  const total = sumItems(a.items) + sumTax(a.tax);
  return [
    ...a.items.map((it) => lineOf(it, 'debit')),
    ...(a.tax ?? []).map((it) => lineOf(it, 'debit')),
    {
      ledgerId: a.partyLedgerId,
      side: 'credit',
      minor: total,
    },
  ];
}

/**
 * Purchase invoice (or an expense on credit): each item debits an expense or asset ledger; the vendor's
 * payable ledger is credited with the total and carries the bill, numbered with the vendor's own invoice number.
 */
export function purchaseInvoiceLines(a: {
  partyLedgerId: string;
  billNo: string;
  items: readonly ItemInput[];
  /** Input tax, one entry per ledger: debited, and included in the vendor's total. */
  tax?: readonly ItemInput[];
  /** Reverse charge: the tax we owe ourselves. Credited here, and then the vendor is not owed the tax. */
  selfAssessed?: readonly ItemInput[];
  dueDate?: string;
  /** The date on the supplier's invoice, when booked later. */
  billDate?: string;
  /** Tax deducted at source: owed to the government, so the vendor is owed that much less. */
  deducted?: readonly ItemInput[];
  roundOff?: RoundOff;
}): DraftLine[] {
  const billed = sumItems(a.items) + sumTax(a.tax) - sumTax(a.selfAssessed);
  // The supplier's own total is what is rounded, before any tax is deducted from it.
  const rounding = a.roundOff ? roundingOf(billed, a.roundOff.unitMinor) : 0n;
  const total = billed + rounding - sumTax(a.deducted);
  return [
    ...a.items.map((it) => lineOf(it, 'debit')),
    ...(a.tax ?? []).map((it) => lineOf(it, 'debit')),
    ...(a.selfAssessed ?? []).map((it) => lineOf(it, 'credit')),
    ...(a.deducted ?? []).map((it) => lineOf(it, 'credit')),
    ...roundOffLine(a.roundOff, rounding, 'debit'),
    {
      ledgerId: a.partyLedgerId,
      side: 'credit',
      minor: total,
      bill: {
        billNo: a.billNo,
        ...(a.dueDate ? { dueDate: a.dueDate } : {}),
        ...(a.billDate ? { documentDate: a.billDate } : {}),
      },
    },
  ];
}

/**
 * Purchase return (debit note): the vendor's payable ledger is debited with the total as an unallocated
 * settlement (no bill is created); each item credits an expense or asset ledger and input tax is credited.
 */
export function purchaseReturnLines(a: {
  partyLedgerId: string;
  items: readonly ItemInput[];
  /** Input tax, one entry per ledger: credited, and included in the vendor's debit total. */
  tax?: readonly ItemInput[];
  /** Reverse charge: what we owed ourselves on the returned goods, now debited back. */
  selfAssessed?: readonly ItemInput[];
}): DraftLine[] {
  const total = sumItems(a.items) + sumTax(a.tax) - sumTax(a.selfAssessed);
  return [
    {
      ledgerId: a.partyLedgerId,
      side: 'debit',
      minor: total,
    },
    ...a.items.map((it) => lineOf(it, 'credit')),
    ...(a.tax ?? []).map((it) => lineOf(it, 'credit')),
    ...(a.selfAssessed ?? []).map((it) => lineOf(it, 'debit')),
  ];
}

/** An expense paid now: each item debits an expense ledger; cash or bank is credited with the total. No bill. */
export function paidExpenseLines(a: {
  paidFromLedgerId: string;
  items: readonly ItemInput[];
  tax?: readonly ItemInput[];
  selfAssessed?: readonly ItemInput[];
}): DraftLine[] {
  const total = sumItems(a.items) + sumTax(a.tax) - sumTax(a.selfAssessed);
  return [
    ...a.items.map((it) => lineOf(it, 'debit')),
    ...(a.tax ?? []).map((it) => lineOf(it, 'debit')),
    ...(a.selfAssessed ?? []).map((it) => lineOf(it, 'credit')),
    { ledgerId: a.paidFromLedgerId, side: 'credit', minor: total },
  ];
}

/** Income received at once: money in, income and output tax out. */
export function receivedIncomeLines(a: {
  receivedIntoLedgerId: string;
  items: readonly ItemInput[];
  tax?: readonly ItemInput[];
}): DraftLine[] {
  return [
    {
      ledgerId: a.receivedIntoLedgerId,
      side: 'debit',
      minor: sumItems(a.items) + sumTax(a.tax),
    },
    ...a.items.map((it) => lineOf(it, 'credit')),
    ...(a.tax ?? []).map((it) => lineOf(it, 'credit')),
  ];
}
