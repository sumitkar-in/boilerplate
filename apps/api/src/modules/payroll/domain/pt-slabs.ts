import type { Slab } from '../rules/presets';

const DIGITS = /^\d+$/;

/** Why a professional tax table cannot be used, or null: it must cover every wage once, from zero upwards. */
export function ptSlabError(value: unknown): string | null {
  if (!Array.isArray(value) || !value.length) return 'Give at least one slab';
  let next: string | null = '0';
  for (const slab of value as Partial<Slab>[]) {
    const { fromMinor, toMinor, amountMinor } = slab ?? {};
    if (next === null) return 'Nothing can follow the open-ended slab';
    if (!DIGITS.test(amountMinor ?? '')) return 'Each slab needs an amount';
    if (fromMinor !== next)
      return 'Slabs must follow on from zero without gaps';
    if (toMinor !== null) {
      if (!DIGITS.test(toMinor ?? '') || BigInt(toMinor!) <= BigInt(fromMinor))
        return 'Each slab must end above where it starts';
    }
    next = toMinor!;
  }
  return next === null ? null : 'The last slab must have no upper limit';
}
