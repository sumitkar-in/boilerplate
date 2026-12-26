import type { TaxLineDraft } from './voucher';

export class NoteRuleError extends Error {}

/** `amount * part / whole`, rounded half up. */
const portion = (amount: bigint, part: bigint, whole: bigint) =>
  (amount * part * 2n + whole) / (whole * 2n);

export type NoteTaxInput = {
  /** The taxable value of the original item. */
  itemTaxable: bigint;
  /** The taxable value already taken back from it by live notes. */
  taken: bigint;
  /** The taxable value this note takes back. */
  amount: bigint;
  /** The tax the original item bore. */
  original: readonly TaxLineDraft[];
};

/**
 * The tax a note reverses on one item, at the original's rates. It is worked out on the running total, so the
 * notes on an item add up to exactly its tax and no rounding can leave or exceed a minor unit.
 */
export function noteTax(a: NoteTaxInput): TaxLineDraft[] {
  const { itemTaxable, taken, amount } = a;
  if (amount <= 0n) throw new NoteRuleError('The amount must be positive');
  if (taken + amount > itemTaxable)
    throw new NoteRuleError(
      `Only ${itemTaxable - taken} of this item is left to take back`,
    );
  const share = (of: bigint) =>
    portion(of, taken + amount, itemTaxable) - portion(of, taken, itemTaxable);
  return a.original.map((l) => ({
    ...l,
    baseMinor: share(l.baseMinor),
    amountMinor: share(l.amountMinor),
  }));
}
