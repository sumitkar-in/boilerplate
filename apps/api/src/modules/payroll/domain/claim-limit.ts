/** A category's limits in one currency. Null is no limit. */
export interface ClaimLimits {
  maxClaimMinor: bigint | null;
  monthlyLimitMinor: bigint | null;
  limitCurrency: string | null;
}

/** Why a claim is over its category's limits, or null. `usedMinor` is what already counts in the month. */
export function overLimit(
  limits: ClaimLimits,
  claim: { amountMinor: bigint; currency: string; usedMinor: bigint },
): 'CURRENCY' | 'CLAIM' | 'MONTH' | null {
  const { maxClaimMinor, monthlyLimitMinor, limitCurrency } = limits;
  if (maxClaimMinor === null && monthlyLimitMinor === null) return null;
  if (limitCurrency !== claim.currency) return 'CURRENCY';
  if (maxClaimMinor !== null && claim.amountMinor > maxClaimMinor)
    return 'CLAIM';
  if (
    monthlyLimitMinor !== null &&
    claim.usedMinor + claim.amountMinor > monthlyLimitMinor
  )
    return 'MONTH';
  return null;
}
