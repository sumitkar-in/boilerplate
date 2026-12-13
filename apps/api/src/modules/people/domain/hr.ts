import type { FormatRule } from '../rules/presets';

/** A broken HR rule; the service maps it to 400. */
export class HrRuleError extends Error {}

const parse = (date: string): Date => {
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date)
    throw new HrRuleError(`${date} is not a date`);
  return d;
};

/** Joining cannot be after `today`; leaving must come after joining. */
export function validateDates(
  joiningDate: string,
  leavingDate: string | null | undefined,
  today: string,
): void {
  parse(joiningDate);
  if (joiningDate > today)
    throw new HrRuleError('The joining date cannot be in the future');
  if (leavingDate) {
    parse(leavingDate);
    if (leavingDate <= joiningDate)
      throw new HrRuleError('The leaving date must be after the joining date');
  }
}

/** A leaving date makes the employee inactive; clearing it reactivates. */
export const isActiveFor = (leavingDate: string | null | undefined): boolean =>
  !leavingDate;

/** Normalises as the rule says, then checks the pattern. Returns the value to store. */
export function normaliseIdentifier(raw: string, rule: FormatRule): string {
  const trimmed = raw.trim();
  const value =
    rule.normalise === 'upper'
      ? trimmed.toUpperCase().replace(/\s+/g, '')
      : rule.normalise === 'digits'
        ? trimmed.replace(/[\s-]/g, '')
        : trimmed;
  if (!new RegExp(rule.pattern).test(value))
    throw new HrRuleError('The value does not match the expected format');
  return value;
}

/** Everything but the last `visible` characters is hidden. */
export function maskIdentifier(value: string, visible: number): string {
  if (visible >= value.length) return value;
  return `${'*'.repeat(value.length - visible)}${value.slice(value.length - visible)}`;
}

/** `YYYY-MM` for a date. */
export const monthOf = (date: string): string => date.slice(0, 7);

/** The status in force for a month: the latest entry whose month is not after it. */
export function statusFor<T extends { effectiveMonth: string }>(
  entries: T[],
  month: string,
): T | undefined {
  return entries
    .filter((e) => e.effectiveMonth <= month)
    .sort((a, b) => a.effectiveMonth.localeCompare(b.effectiveMonth))
    .pop();
}

export interface Stint {
  joinedOn: string;
  leftOn: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const dayNumber = (date: string): number => parse(date).getTime() / DAY_MS;

/**
 * A new stint can start only after the last one ended, and not in the future. Stints never overlap, and only the
 * latest can be open.
 */
export function validateRejoin(
  stints: Stint[],
  joiningDate: string,
  today: string,
): void {
  parse(joiningDate);
  if (joiningDate > today)
    throw new HrRuleError('The joining date cannot be in the future');
  if (stints.some((s) => s.leftOn === null))
    throw new HrRuleError(
      'The employee is still employed: record the leaving date first',
    );
  const lastLeft = stints
    .map((s) => s.leftOn as string)
    .sort()
    .pop();
  if (lastLeft && joiningDate <= lastLeft)
    throw new HrRuleError(
      'The new joining date must be after the last leaving date',
    );
}

/**
 * Days of the inclusive range `from`..`to` that fall inside any stint (the joining day and the leaving day both
 * count as worked). Payroll uses this to prorate a month for someone who joined, left or came back mid-month.
 */
export function activeDays(stints: Stint[], from: string, to: string): number {
  const start = dayNumber(from);
  const end = dayNumber(to);
  let days = 0;
  for (let d = start; d <= end; d++) {
    const date = new Date(d * DAY_MS).toISOString().slice(0, 10);
    if (
      stints.some(
        (s) => s.joinedOn <= date && (s.leftOn === null || date <= s.leftOn),
      )
    )
      days++;
  }
  return days;
}
