import { daysBetween } from './ageing';

/** Credit days are whole days. The ceiling is declared once, here; the DTO and the checks share it. */
export const MAX_CREDIT_DAYS = 3650;

/** A date `days` after `date` (both YYYY-MM-DD), by calendar days. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** The due date of a bill when the request gave none: the bill date plus the party's credit days, if it has any. */
export function dueDateFromCreditDays(
  billDate: string,
  creditDays: number | null,
): string | undefined {
  return creditDays === null ? undefined : addDays(billDate, creditDays);
}

export interface CreditWarning {
  code: 'credit_limit_exceeded';
  limitMinor: bigint;
  exposureMinor: bigint;
  currency: string;
}

/**
 * A warning when what the party owes after this invoice is above its limit. No limit, a different currency or
 * a balance within the limit give none. This never blocks anything.
 */
export function creditWarning(a: {
  limitMinor: bigint | null;
  limitCurrency: string | null;
  exposureMinor: bigint;
  currency: string;
}): CreditWarning | null {
  if (a.limitMinor === null || a.limitCurrency !== a.currency) return null;
  if (a.exposureMinor <= a.limitMinor) return null;
  return {
    code: 'credit_limit_exceeded',
    limitMinor: a.limitMinor,
    exposureMinor: a.exposureMinor,
    currency: a.currency,
  };
}

/** Whole days a due date is after the bill date; used by tests to show credit days survive a round trip. */
export const creditDaysBetween = daysBetween;
