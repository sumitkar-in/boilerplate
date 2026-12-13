/** Loans taken and mortgages are owed by us; everything else (loans given, deposits placed) is owed to us. */
export const isPayable = (kind: string): boolean =>
  kind === 'loan_taken' || kind === 'mortgage';

export interface LoanLedgers {
  principal: string;
  interest: string;
  accrued: string;
  settlement: string;
}
export interface PostingLine {
  ledgerId: string;
  side: 'debit' | 'credit';
  minor: bigint;
}

const keep = (l: PostingLine) => l.minor > 0n;
const line = (
  ledgerId: string,
  side: 'debit' | 'credit',
  minor: bigint,
): PostingLine => ({ ledgerId, side, minor });

/** Money leaves (loan given) or arrives (loan taken). */
export function disbursalLines(
  kind: string,
  l: LoanLedgers,
  principal: bigint,
): PostingLine[] {
  const payable = isPayable(kind);
  return [
    line(
      l.settlement,
      payable ? ('debit' as const) : ('credit' as const),
      principal,
    ),
    line(
      l.principal,
      payable ? ('credit' as const) : ('debit' as const),
      principal,
    ),
  ].filter(keep);
}

/**
 * A repayment: principal, interest and penalty. Interest first clears what was accrued; the rest, and the
 * penalty, go to the interest ledger. The settlement side carries the total, so the journal always balances.
 */
export function repaymentLines(
  kind: string,
  l: LoanLedgers,
  parts: {
    principal: bigint;
    interest: bigint;
    penalty: bigint;
    accruedBefore: bigint;
  },
): PostingLine[] {
  const payable = isPayable(kind);
  const fromAccrued =
    parts.interest < parts.accruedBefore ? parts.interest : parts.accruedBefore;
  const income = parts.interest - fromAccrued + parts.penalty;
  const total = parts.principal + parts.interest + parts.penalty;
  const book = payable ? ('debit' as const) : ('credit' as const);
  const cash = payable ? ('credit' as const) : ('debit' as const);
  return [
    line(l.settlement, cash, total),
    line(l.principal, book, parts.principal),
    line(l.accrued, book, fromAccrued),
    line(l.interest, book, income),
  ].filter(keep);
}

export function accrualLines(
  kind: string,
  l: LoanLedgers,
  amount: bigint,
): PostingLine[] {
  const payable = isPayable(kind);
  return [
    line(
      l.interest,
      payable ? ('debit' as const) : ('credit' as const),
      amount,
    ),
    line(l.accrued, payable ? ('credit' as const) : ('debit' as const), amount),
  ].filter(keep);
}

/** How much of the interest paid came out of accrued interest. */
export const accruedUsed = (interest: bigint, accrued: bigint): bigint =>
  interest < accrued ? interest : accrued;
