import { PayrollRuleError } from './formula';

export interface JournalInput {
  code: string;
  kind: 'earning' | 'deduction' | 'employer';
  amountMinor: bigint;
  /** Where the cost is booked. */
  expenseLedgerId: string | null;
  /** Where the amount owed is booked (a statutory payable, or the ledger a recovery clears). */
  payableLedgerId: string | null;
}
export interface JournalLine {
  ledgerId: string;
  side: 'debit' | 'credit';
  minor: bigint;
}

/**
 * One journal for a whole run, summed by ledger and side, no per-employee ledger:
 *  - an earning debits its expense ledger (its pay is part of the net owed to employees);
 *  - a deduction credits its payable ledger (held back from pay);
 *  - an employer contribution debits its expense ledger and credits its payable ledger;
 *  - the net pay owed credits the net salary payable ledger.
 * Debits equal credits by construction; a mismatch is a bug and is refused.
 */
export function journalLines(
  rows: JournalInput[],
  netMinor: bigint,
  netPayableLedgerId: string,
): JournalLine[] {
  const sums = new Map<string, bigint>();
  const add = (
    ledgerId: string | null,
    side: 'debit' | 'credit',
    code: string,
    signed: bigint,
  ) => {
    if (signed === 0n) return;
    if (!ledgerId)
      throw new PayrollRuleError(
        `${code} has no ${side === 'debit' ? 'expense' : 'payable'} ledger`,
      );
    // A correction can be negative: a credit to an expense, a debit to a payable. Flip the side, keep the amount positive.
    const negative = signed < 0n;
    const real = negative ? (side === 'debit' ? 'credit' : 'debit') : side;
    const key = `${real}:${ledgerId}`;
    sums.set(key, (sums.get(key) ?? 0n) + (negative ? -signed : signed));
  };
  for (const r of rows) {
    if (r.kind === 'earning')
      add(r.expenseLedgerId, 'debit', r.code, r.amountMinor);
    else if (r.kind === 'deduction')
      add(r.payableLedgerId, 'credit', r.code, r.amountMinor);
    else {
      add(r.expenseLedgerId, 'debit', r.code, r.amountMinor);
      add(r.payableLedgerId, 'credit', r.code, r.amountMinor);
    }
  }
  add(netPayableLedgerId, 'credit', 'NET', netMinor);
  const lines = [...sums].map(([key, minor]) => {
    const [side, ledgerId] = key.split(':');
    return { ledgerId, side: side as 'debit' | 'credit', minor };
  });
  const total = (s: 'debit' | 'credit') =>
    lines.filter((l) => l.side === s).reduce((t, l) => t + l.minor, 0n);
  if (total('debit') !== total('credit'))
    throw new PayrollRuleError('The payroll journal does not balance');
  return lines;
}
