const BP = 10_000n;

export type Variance = {
  varianceMinor: bigint;
  utilisationBp: number | null;
  overspent: boolean;
};

/**
 * Budget against actual. Variance is budget less actual. A line is over once actual passes `alertPercent` of
 * the budget; income above budget is not an overspend.
 */
export function variance(
  budget: bigint,
  actual: bigint,
  alertPercent: number,
  spending: boolean,
): Variance {
  return {
    varianceMinor: budget - actual,
    utilisationBp: budget === 0n ? null : Number((actual * BP) / budget),
    overspent: spending && actual * 100n > budget * BigInt(alertPercent),
  };
}
