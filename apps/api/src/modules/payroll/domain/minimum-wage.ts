import type { PayrollWageCategory } from '@boilerplate/contracts';

/** What the notification gives for one category. Only the basis that is stated is checked. */
export interface MinimumRate {
  monthlyMinor?: string;
  dailyMinor?: string;
  hourlyMinor?: string;
}

/** A `min_wage.<STATE>` rule, entered by the tenant from the state's notification. */
export interface MinimumWage {
  rates: Partial<Record<PayrollWageCategory, MinimumRate>>;
}

export type MinimumWageCode =
  'BELOW_MINIMUM_WAGE' | 'MINIMUM_WAGE_NOT_SET' | 'MINIMUM_WAGE_NOT_CHECKED';

const FIELD = {
  monthly: 'monthlyMinor',
  daily: 'dailyMinor',
  hourly: 'hourlyMinor',
} as const;

/**
 * Compares the agreed wage (a month's amount, or a rate) with the floor. Null when it is met, or when the
 * person has no category.
 */
export function checkMinimumWage(input: {
  category: PayrollWageCategory | null;
  basis: keyof typeof FIELD;
  wageMinor: bigint | null;
  rule: MinimumWage | undefined;
}): MinimumWageCode | null {
  if (!input.category) return null;
  const floor = input.rule?.rates[input.category]?.[FIELD[input.basis]];
  if (floor === undefined) return 'MINIMUM_WAGE_NOT_SET';
  if (input.wageMinor === null) return 'MINIMUM_WAGE_NOT_CHECKED';
  return input.wageMinor < BigInt(floor) ? 'BELOW_MINIMUM_WAGE' : null;
}
