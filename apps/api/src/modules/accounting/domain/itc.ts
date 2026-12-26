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
