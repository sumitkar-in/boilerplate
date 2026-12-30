import { assertRealDate, PeriodLockError } from './period-lock';

/** A broken bill rule; the service maps it to 400. */
export class BillRuleError extends Error {}

export type BillDirection = 'receivable' | 'payable';
export type LedgerRole = 'receivable' | 'payable';

/**
 * A voucher line creates a bill only when it raises the party's balance: a debit to a customer's receivable
 * ledger (an invoice) or a credit to a vendor's payable ledger (a bill). The opposite sides are settlements
 * (receipts, payments, credit notes), which are allocated against bills, never bills themselves.
 */
export function billDirection(
  side: 'debit' | 'credit',
  role: LedgerRole,
): BillDirection {
  if (role === 'receivable' && side === 'debit') return 'receivable';
  if (role === 'payable' && side === 'credit') return 'payable';
  throw new BillRuleError(
    role === 'receivable'
      ? 'A bill on a receivable ledger must be a debit; a credit is a settlement'
      : 'A bill on a payable ledger must be a credit; a debit is a settlement',
  );
}

export const MAX_BILL_NO = 64;

/** Trimmed, non-empty, at most 64 characters. Compared case-insensitively when checking for duplicates. */
export function normalizeBillNo(billNo: string): string {
  const v = billNo.trim();
  if (v.length === 0 || v.length > MAX_BILL_NO) {
    throw new BillRuleError(
      `Bill number must be 1 to ${MAX_BILL_NO} characters`,
    );
  }
  return v;
}

/** The supplier's own invoice date, or null when it is the day the bill is booked. It cannot be later. */
export function resolveDocumentDate(
  billDate: string,
  documentDate?: string,
): string | null {
  if (documentDate === undefined || documentDate === billDate) return null;
  try {
    assertRealDate(documentDate, 'Supplier invoice date');
  } catch (e) {
    if (e instanceof PeriodLockError) throw new BillRuleError(e.message);
    throw e;
  }
  if (documentDate > billDate)
    throw new BillRuleError(
      'The supplier invoice date cannot be after the date it is booked',
    );
  return documentDate;
}

/** The due date defaults to the bill date (due on receipt); it cannot be earlier. */
export function resolveDueDate(billDate: string, dueDate?: string): string {
  if (dueDate === undefined) return billDate;
  try {
    assertRealDate(dueDate, 'Due date');
  } catch (e) {
    if (e instanceof PeriodLockError) throw new BillRuleError(e.message);
    throw e;
  }
  if (dueDate < billDate) {
    throw new BillRuleError('The due date cannot be before the bill date');
  }
  return dueDate;
}
