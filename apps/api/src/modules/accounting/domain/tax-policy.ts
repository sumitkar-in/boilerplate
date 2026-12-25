import type { CreditTreatment, TaxDirection, TaxTreatment } from './tax-plan';

/** Pure lookups over the tenant's tax policy rows. The service loads them; nothing here reads a database. */

export class TaxPolicyError extends Error {}

export const ledgerMapKey = (
  direction: TaxDirection | 'reverse',
  component: string,
  treatment: TaxTreatment,
): string => `${direction}\u0000${component}\u0000${treatment}`;

/** The credit treatment of a rate class; a missing rule is an error, never a silent "claimable". */
export function creditFor(
  rules: ReadonlyMap<string, CreditTreatment>,
  rateClass: string,
): CreditTreatment {
  const hit = rules.get(rateClass);
  if (!hit) {
    throw new TaxPolicyError(
      `No input credit rule for rate class "${rateClass}": install the tax preset or set the rule in the tax settings`,
    );
  }
  return hit;
}

/** The ledger a component posts to; unmapped is an error so tax never lands on a guessed ledger. */
export function ledgerFor(
  map: ReadonlyMap<string, string>,
  direction: TaxDirection,
  component: string,
  treatment: TaxTreatment,
): string {
  const hit = map.get(ledgerMapKey(direction, component, treatment));
  if (!hit) {
    throw new TaxPolicyError(
      `No ${treatment} ledger is mapped for tax component "${component}": map it in the tax settings`,
    );
  }
  return hit;
}

/** The nature a ledger needs for a treatment, so tax is never posted to the wrong side of the books. */
export const NATURE_FOR_TREATMENT: Readonly<Record<TaxTreatment, string>> = {
  payable: 'liability',
  recoverable: 'asset',
  blocked: 'expense',
};

/** A tax ledger must not also be an item's ledger: the commit check compares sums per ledger. */
export function assertDisjoint(
  taxLedgerIds: Iterable<string>,
  itemLedgerIds: readonly string[],
): void {
  const items = new Set(itemLedgerIds);
  for (const id of taxLedgerIds) {
    if (items.has(id)) {
      throw new TaxPolicyError(
        'A tax ledger is also used as an item ledger on this document: choose a different item ledger',
      );
    }
  }
}
