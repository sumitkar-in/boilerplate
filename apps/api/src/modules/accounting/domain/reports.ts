export type Side = 'Dr' | 'Cr' | '';

/** Debit minus credit: positive is a net debit, negative a net credit. */
export const signed = (debit: bigint, credit: bigint): bigint => debit - credit;

/** A signed balance as an amount plus the side it sits on (zero has no side). */
export function toBalance(value: bigint): { minor: bigint; side: Side } {
  if (value === 0n) return { minor: 0n, side: '' };
  return value > 0n
    ? { minor: value, side: 'Dr' }
    : { minor: -value, side: 'Cr' };
}

export interface TrialBalanceInput {
  /** Net movement before the period (debit minus credit). */
  opening: bigint;
  debit: bigint;
  credit: bigint;
}

export interface TrialBalanceRow {
  openingDebit: bigint;
  openingCredit: bigint;
  debit: bigint;
  credit: bigint;
  closingDebit: bigint;
  closingCredit: bigint;
}

/** One ledger's trial balance line: opening and closing each shown net on a single side. */
export function trialBalanceRow(i: TrialBalanceInput): TrialBalanceRow {
  const open = toBalance(i.opening);
  const close = toBalance(i.opening + signed(i.debit, i.credit));
  return {
    openingDebit: open.side === 'Dr' ? open.minor : 0n,
    openingCredit: open.side === 'Cr' ? open.minor : 0n,
    debit: i.debit,
    credit: i.credit,
    closingDebit: close.side === 'Dr' ? close.minor : 0n,
    closingCredit: close.side === 'Cr' ? close.minor : 0n,
  };
}

export interface TrialBalanceTotals extends TrialBalanceRow {
  /** Every column pair agrees: opening, period and closing debits equal their credits. */
  balanced: boolean;
}

export function sumTrialBalance(
  rows: readonly TrialBalanceRow[],
): TrialBalanceTotals {
  const t = rows.reduce<TrialBalanceRow>(
    (a, r) => ({
      openingDebit: a.openingDebit + r.openingDebit,
      openingCredit: a.openingCredit + r.openingCredit,
      debit: a.debit + r.debit,
      credit: a.credit + r.credit,
      closingDebit: a.closingDebit + r.closingDebit,
      closingCredit: a.closingCredit + r.closingCredit,
    }),
    {
      openingDebit: 0n,
      openingCredit: 0n,
      debit: 0n,
      credit: 0n,
      closingDebit: 0n,
      closingCredit: 0n,
    },
  );
  return {
    ...t,
    balanced:
      t.openingDebit === t.openingCredit &&
      t.debit === t.credit &&
      t.closingDebit === t.closingCredit,
  };
}

export class ReportRangeError extends Error {}

/** A report range: both ends optional, each a real `YYYY-MM-DD`, `from` not after `to`. */
export function assertRange(from?: string, to?: string): void {
  for (const [label, v] of [
    ['from', from],
    ['to', to],
  ] as const) {
    if (v === undefined) continue;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    const ok =
      m !== null &&
      new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toISOString().slice(0, 10) ===
        v;
    if (!ok)
      throw new ReportRangeError(`"${label}" must be a real date (YYYY-MM-DD)`);
  }
  if (from !== undefined && to !== undefined && from > to) {
    throw new ReportRangeError('"from" must not be after "to"');
  }
}
