export type RatioInput = {
  /** Null where the chart has no such group. */
  currentAssets: bigint | null;
  currentLiabilities: bigint | null;
  inventory: bigint | null;
  liabilities: bigint;
  equity: bigint;
  income: bigint;
  profit: bigint;
};

/** `num / den` to two decimals, rounded half away from zero; null when there is nothing to divide by. */
export function ratio(num: bigint | null, den: bigint | null, scale = 1n) {
  if (num === null || den === null || den === 0n) return null;
  const negative = num < 0n !== den < 0n;
  const a = (num < 0n ? -num : num) * scale * 100n;
  const b = den < 0n ? -den : den;
  const cents = (a * 2n + b) / (b * 2n);
  const sign = negative && cents !== 0n ? '-' : '';
  return `${sign}${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
}

export function financialRatios(i: RatioInput) {
  return {
    current: ratio(i.currentAssets, i.currentLiabilities),
    quick: ratio(
      i.currentAssets === null ? null : i.currentAssets - (i.inventory ?? 0n),
      i.currentLiabilities,
    ),
    netMarginPercent: ratio(i.profit, i.income, 100n),
    debtToEquity: ratio(i.liabilities, i.equity),
  };
}
