/** How much of one tax line may still be reversed or reclaimed. */
export interface Adjustment {
  kind: 'reversal' | 'reclaim';
  amountMinor: bigint;
  posted: boolean;
}

export function itcRoom(lineMinor: bigint, live: Adjustment[]) {
  const sum = (kind: Adjustment['kind'], postedOnly: boolean) =>
    live
      .filter((a) => a.kind === kind && (!postedOnly || a.posted))
      .reduce((total, a) => total + a.amountMinor, 0n);
  return {
    reversedMinor: sum('reversal', true),
    reclaimedMinor: sum('reclaim', true),
    pendingMinor: live
      .filter((a) => !a.posted)
      .reduce((total, a) => total + a.amountMinor, 0n),
    // A reclaim waiting for approval does not yet make room to reverse again.
    reversibleMinor: lineMinor - sum('reversal', false) + sum('reclaim', true),
    reclaimableMinor: sum('reversal', true) - sum('reclaim', false),
  };
}

/** The last day on which the credit of an invoice of this date can be taken. */
export function claimDeadline(
  documentDate: string,
  rule: {
    claimUntil: { month: number; day: number };
    yearStartMonth: number;
  },
): string {
  const [year, month] = documentDate.split('-').map(Number);
  // The calendar year in which the invoice's tax year ends.
  const ends =
    month >= rule.yearStartMonth && rule.yearStartMonth > 1 ? year + 1 : year;
  const { month: m, day } = rule.claimUntil;
  const two = (n: number) => String(n).padStart(2, '0');
  // A date that falls before the year's end is one in the year after it.
  const after = rule.yearStartMonth > 1 && m >= rule.yearStartMonth;
  return `${after ? ends : ends + 1}-${two(m)}-${two(day)}`;
}

/** The credit to give back on a bill not fully paid: the unpaid share of it, less what already was. */
export function unpaidCredit(a: {
  lineMinor: bigint;
  outstandingMinor: bigint;
  billMinor: bigint;
  /** Reversed so far and not taken again. */
  givenBackMinor: bigint;
}): bigint {
  if (a.billMinor <= 0n || a.outstandingMinor <= 0n) return 0n;
  const share = (a.lineMinor * a.outstandingMinor) / a.billMinor;
  return share > a.givenBackMinor ? share - a.givenBackMinor : 0n;
}
