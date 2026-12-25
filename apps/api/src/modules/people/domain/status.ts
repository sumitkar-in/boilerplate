import type { HrEmploymentStatus } from '@boilerplate/contracts';

export type StatusFacts = {
  leavingDate: string | null;
  probationEndDate: string | null;
  confirmationDate: string | null;
};
export type Period = { fromDate: string; toDate: string | null };

export const covers = (p: Period, day: string) =>
  p.fromDate <= day && (p.toDate === null || p.toDate >= day);

/** Dates are ISO strings, so they compare as text. The leaving date itself counts as left. */
export function employmentStatus(
  facts: StatusFacts,
  suspensions: readonly Period[],
  today: string,
): HrEmploymentStatus {
  if (facts.leavingDate && facts.leavingDate <= today) return 'left';
  if (suspensions.some((s) => covers(s, today))) return 'suspended';
  if (facts.leavingDate) return 'notice';
  if (facts.probationEndDate && !facts.confirmationDate) return 'probation';
  return 'confirmed';
}
