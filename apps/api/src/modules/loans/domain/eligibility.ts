/** A product's limits on one loan. Null is no limit. */
export interface LoanLimits {
  maxPrincipalMinor: bigint | null;
  maxPrincipalCurrency: string | null;
  maxOpenPerEmployee: number | null;
}

/** Why a new loan is outside its product's limits, or null. */
export function ineligibility(
  limits: LoanLimits,
  loan: {
    principalMinor: bigint;
    currency: string;
    /** Loans of this product the employee already has open; null when not for an employee. */
    open: number | null;
  },
): string | null {
  const { maxPrincipalMinor: max, maxOpenPerEmployee } = limits;
  if (max !== null) {
    if (limits.maxPrincipalCurrency !== loan.currency)
      return 'The limit of this product is in another currency';
    if (loan.principalMinor > max)
      return 'This is more than the product lends at once';
  }
  if (
    maxOpenPerEmployee !== null &&
    loan.open !== null &&
    loan.open >= maxOpenPerEmployee
  )
    return 'The employee already has as many of these loans as the product allows';
  return null;
}
