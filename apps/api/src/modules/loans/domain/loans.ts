import {
  Rational,
  money,
  mul,
  round,
  type CurrencyCode,
  type RoundingMode,
} from '../../../core/money';

/** A broken loan rule; the service maps it to 400. */
export class LoanRuleError extends Error {}

export type AmortisationMethod = 'emi' | 'flat' | 'interest_only';
/** How days are counted between two dates, from the dated rule data. */
export type DayCount = '30_360' | 'act_365' | 'act_360';

const BP_SCALE = 10_000n;
const MONTHS_PER_YEAR = 12n;
const DAY_MS = 24 * 60 * 60 * 1000;

const parse = (date: string): Date => {
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date)
    throw new LoanRuleError(`${date} is not a date`);
  return d;
};
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** The same day `months` later; a day that does not exist there falls on the month's last day. */
export function addMonths(date: string, months: number): string {
  const d = parse(date);
  const target = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1),
  );
  const last = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(d.getUTCDate(), last));
  return iso(target);
}

/** Days from `from` to `to` under a basis, plus the days in its year. */
export function dayCountFraction(
  from: string,
  to: string,
  basis: DayCount,
): Rational {
  const a = parse(from);
  const b = parse(to);
  if (b < a) throw new LoanRuleError('The end date is before the start date');
  if (basis === '30_360') {
    const d1 = Math.min(a.getUTCDate(), 30);
    const d2 =
      a.getUTCDate() >= 30 ? Math.min(b.getUTCDate(), 30) : b.getUTCDate();
    const days =
      360 * (b.getUTCFullYear() - a.getUTCFullYear()) +
      30 * (b.getUTCMonth() - a.getUTCMonth()) +
      (d2 - d1);
    return new Rational(BigInt(days), 360n);
  }
  const days = Math.round((b.getTime() - a.getTime()) / DAY_MS);
  return new Rational(BigInt(days), basis === 'act_365' ? 365n : 360n);
}

export interface LoanTerms {
  method: AmortisationMethod;
  principalMinor: bigint;
  currency: CurrencyCode;
  /** Yearly rate in basis points. */
  rateBp: number;
  termMonths: number;
  /** The first instalment falls one month after this date. */
  startDate: string;
}

export interface ScheduleLine {
  seq: number;
  dueDate: string;
  principalMinor: bigint;
  interestMinor: bigint;
  /** Principal still owed after this instalment. */
  balanceMinor: bigint;
}

export function validateTerms(t: LoanTerms): void {
  if (t.principalMinor <= 0n)
    throw new LoanRuleError('The principal must be positive');
  if (!Number.isInteger(t.termMonths) || t.termMonths <= 0)
    throw new LoanRuleError('The term must be a whole number of months');
  if (!Number.isInteger(t.rateBp) || t.rateBp < 0)
    throw new LoanRuleError('The rate cannot be negative');
}

const pow = (r: Rational, n: number): Rational => {
  let out = new Rational(1n);
  for (let i = 0; i < n; i++) out = out.mul(r);
  return out;
};

/**
 * The full repayment schedule. Interest of each period is rounded once; principal is the instalment less that
 * interest, and the last line clears whatever is left, so the principal parts add up to exactly the principal.
 * emi: level instalment on the reducing balance. flat: interest on the original principal, principal in equal
 * shares (largest remainder). interest_only: interest each month, all principal in the last.
 */
export function buildSchedule(
  t: LoanTerms,
  mode: RoundingMode,
): ScheduleLine[] {
  validateTerms(t);
  const n = t.termMonths;
  const monthly = new Rational(BigInt(t.rateBp), BP_SCALE * MONTHS_PER_YEAR);
  const lines: ScheduleLine[] = [];
  let balance = t.principalMinor;
  const principal = money(t.principalMinor, t.currency);

  let payment = 0n;
  if (t.method === 'emi') {
    if (monthly.isZero()) {
      payment = round(mul(principal, new Rational(1n, BigInt(n))), mode).minor;
    } else {
      const grow = pow(new Rational(1n).add(monthly), n);
      const factor = monthly.mul(grow).div(grow.add(new Rational(-1n)));
      payment = round(mul(principal, factor), mode).minor;
    }
  }
  const flatShare = t.principalMinor / BigInt(n);
  const flatRemainder = Number(t.principalMinor % BigInt(n));

  for (let seq = 1; seq <= n; seq++) {
    const base = t.method === 'flat' ? principal : money(balance, t.currency);
    const interest = round(mul(base, monthly), mode).minor;
    let part: bigint;
    if (seq === n) part = balance;
    else if (t.method === 'emi') part = payment - interest;
    else if (t.method === 'flat')
      part = flatShare + (seq <= flatRemainder ? 1n : 0n);
    else part = 0n;
    if (part < 0n) part = 0n;
    if (part > balance) part = balance;
    balance -= part;
    lines.push({
      seq,
      dueDate: addMonths(t.startDate, seq),
      principalMinor: part,
      interestMinor: interest,
      balanceMinor: balance,
    });
  }
  return lines;
}

/** Interest on `balanceMinor` for the days from `from` to `to`, rounded once. */
export function accrueInterest(
  balanceMinor: bigint,
  currency: CurrencyCode,
  rateBp: number,
  from: string,
  to: string,
  basis: DayCount,
  mode: RoundingMode,
): bigint {
  if (balanceMinor <= 0n || rateBp === 0 || from === to) return 0n;
  const share = dayCountFraction(from, to, basis).mul(
    new Rational(BigInt(rateBp), BP_SCALE),
  );
  return round(mul(money(balanceMinor, currency), share), mode).minor;
}

/** A rate in force from a date (inclusive). */
export interface RateStep {
  from: string;
  rateBp: number;
}
/** A change of principal that takes effect on a date: negative for a repayment, positive for a disbursal. */
export interface BalanceStep {
  date: string;
  deltaMinor: bigint;
}

/**
 * Interest for `from` to `to` over every stretch in which neither the rate nor the principal changes, summed
 * exactly and rounded once. A rate revision or a repayment inside the period splits it; each stretch uses the rate
 * and balance in force on its own first day, not the ones at the period's start or end.
 */
export function accrueOverSegments(a: {
  openingMinor: bigint;
  baseRateBp: number;
  rateSteps: readonly RateStep[];
  balanceSteps: readonly BalanceStep[];
  from: string;
  to: string;
  basis: DayCount;
  currency: CurrencyCode;
  mode: RoundingMode;
}): bigint {
  const inside = (d: string) => d > a.from && d < a.to;
  const edges = [
    ...new Set([
      a.from,
      ...a.rateSteps.map((r) => r.from).filter(inside),
      ...a.balanceSteps.map((b) => b.date).filter(inside),
      a.to,
    ]),
  ].sort();
  let total = new Rational(0n);
  for (let i = 0; i + 1 < edges.length; i++) {
    const start = edges[i];
    const balance =
      a.openingMinor +
      a.balanceSteps
        .filter((b) => b.date <= start)
        .reduce((s, b) => s + b.deltaMinor, 0n);
    if (balance <= 0n) continue;
    const rate = [...a.rateSteps]
      .filter((r) => r.from <= start)
      .sort((x, y) => (x.from < y.from ? -1 : 1))
      .reduce((_, r) => r.rateBp, a.baseRateBp);
    if (rate === 0) continue;
    const share = dayCountFraction(start, edges[i + 1], a.basis).mul(
      new Rational(BigInt(rate), BP_SCALE),
    );
    total = total.add(share.mul(balance));
  }
  return round({ value: total, currency: a.currency }, a.mode).minor;
}

/**
 * Prepay `amountMinor` of principal after instalment `afterSeq`: the remaining instalments are rebuilt on the
 * smaller balance over the same remaining months (the term stays, the instalment falls).
 */
export function reamortise(
  schedule: ScheduleLine[],
  afterSeq: number,
  amountMinor: bigint,
  terms: Pick<LoanTerms, 'method' | 'currency' | 'rateBp'>,
  mode: RoundingMode,
): ScheduleLine[] {
  const kept = schedule.filter((l) => l.seq <= afterSeq);
  const rest = schedule.filter((l) => l.seq > afterSeq);
  if (rest.length === 0) throw new LoanRuleError('Nothing is left to prepay');
  // What is still owed is the principal still scheduled. The balance of the last kept instalment goes stale once
  // an earlier prepayment has rebuilt the rest, so it is never used here.
  const owed = rest.reduce((s, l) => s + l.principalMinor, 0n);
  if (amountMinor <= 0n || amountMinor > owed)
    throw new LoanRuleError(
      'The prepayment must be between nil and the balance',
    );
  const left = owed - amountMinor;
  if (left === 0n) return kept;
  const rebuilt = buildSchedule(
    {
      method: terms.method,
      principalMinor: left,
      currency: terms.currency,
      rateBp: terms.rateBp,
      termMonths: rest.length,
      startDate: addMonths(rest[0].dueDate, -1),
    },
    mode,
  );
  // The contractual due dates stay; only the amounts are rebuilt.
  return [
    ...kept,
    ...rebuilt.map((l, i) => ({
      ...l,
      seq: l.seq + afterSeq,
      dueDate: rest[i].dueDate,
    })),
  ];
}

/** Overdue penalty: the rate (basis points, yearly) on the overdue amount for the days late. */
export function penaltyFor(
  overdueMinor: bigint,
  currency: CurrencyCode,
  penaltyRateBp: number,
  dueDate: string,
  paidOn: string,
  basis: DayCount,
  mode: RoundingMode,
): bigint {
  if (paidOn <= dueDate) return 0n;
  return accrueInterest(
    overdueMinor,
    currency,
    penaltyRateBp,
    dueDate,
    paidOn,
    basis,
    mode,
  );
}

export type OverdueLine = {
  dueDate: string;
  principalMinor: bigint;
  paidPrincipalMinor: bigint;
  interestMinor: bigint;
  paidInterestMinor: bigint;
  penaltyAssessedMinor: bigint;
  penaltyPaidMinor: bigint;
  penaltyThrough: string | null;
};

/**
 * Penalty owed on each instalment as of a date: what was assessed and not paid, plus what has run on the overdue
 * part since it was last charged.
 */
export function assessPenalty<L extends OverdueLine>(
  lines: L[],
  terms: {
    currency: CurrencyCode;
    penaltyBp: number;
    on: string;
    basis: DayCount;
    mode: RoundingMode;
  },
) {
  return lines.map((l) => {
    const overdue =
      l.principalMinor -
      l.paidPrincipalMinor +
      (l.interestMinor - l.paidInterestMinor);
    const since =
      l.penaltyThrough && l.penaltyThrough > l.dueDate
        ? l.penaltyThrough
        : l.dueDate;
    const fresh =
      overdue > 0n
        ? penaltyFor(
            overdue,
            terms.currency,
            terms.penaltyBp,
            since,
            terms.on,
            terms.basis,
            terms.mode,
          )
        : 0n;
    const assessed = l.penaltyAssessedMinor + fresh;
    return {
      l,
      fresh,
      assessed,
      owed: assessed - l.penaltyPaidMinor,
      through: terms.on > since && overdue > 0n ? terms.on : since,
    };
  });
}
