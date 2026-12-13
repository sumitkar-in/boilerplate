import {
  allocate,
  money,
  mul,
  Rate,
  Rational,
  round,
  type CurrencyCode,
  type RoundingMode,
} from '../../../core/money';

/** A broken tax input; the service maps it to 400. */
export class TaxRuleError extends Error {}

/** Where a supply happens relative to the supplier's sub-jurisdiction: inside it, or into another one. */
export type Supply = 'within' | 'between';
export type Scope = 'always' | Supply;

export interface TaxComponentRate {
  component: string;
  scope: Scope;
  /** Basis points: 1800 = 18%. Integer, never a float (M9). */
  rateBp: number;
}

export interface TaxCalcInput {
  currency: CurrencyCode;
  /** Positive minor-unit amounts, one per document line. */
  lines: readonly bigint[];
  components: readonly TaxComponentRate[];
  supply: Supply;
  /** True when each line amount already includes the tax (extract it, M8). */
  priceInclusive: boolean;
  mode: RoundingMode;
}

export interface TaxCalcLine {
  baseMinor: bigint;
  taxMinor: bigint;
  components: Array<{
    component: string;
    rateBp: number;
    amountMinor: bigint;
  }>;
}

export interface TaxCalcResult {
  lines: TaxCalcLine[];
  baseMinor: bigint;
  taxMinor: bigint;
  /** Base plus tax: what the customer pays. */
  grossMinor: bigint;
}

/** Components that apply to a supply: those scoped always, plus those scoped to this kind of supply. */
export const applicableComponents = (
  components: readonly TaxComponentRate[],
  supply: Supply,
): TaxComponentRate[] =>
  components.filter((c) => c.scope === 'always' || c.scope === supply);

/**
 * Line-level tax: the line's total tax is rounded once, then split across components by rate with
 * largest-remainder allocation, so the parts always add up to the total and no component is rounded on
 * its own (M8). Inclusive prices extract the net with one rounding and take the tax as gross minus net.
 */
export function calculateTax(input: TaxCalcInput): TaxCalcResult {
  if (input.lines.length === 0) throw new TaxRuleError('No lines to tax');
  const parts = applicableComponents(input.components, input.supply);
  for (const c of parts) {
    if (!Number.isInteger(c.rateBp) || c.rateBp < 0 || c.rateBp > 100000)
      throw new TaxRuleError(`Rate for ${c.component} is out of range`);
  }
  const totalBp = parts.reduce((s, c) => s + c.rateBp, 0);
  const weights = parts.map((c) => BigInt(c.rateBp));

  const lines = input.lines.map((amount): TaxCalcLine => {
    if (amount <= 0n) throw new TaxRuleError('Line amounts must be positive');
    let base = amount;
    let tax = 0n;
    if (totalBp > 0) {
      if (input.priceInclusive) {
        base = round(
          mul(
            money(amount, input.currency),
            new Rational(10000n, BigInt(10000 + totalBp)),
          ),
          input.mode,
        ).minor;
        tax = amount - base;
      } else {
        tax = round(
          mul(money(amount, input.currency), Rate.fromBp(totalBp)),
          input.mode,
        ).minor;
      }
    }
    const shares =
      tax === 0n || parts.length === 0
        ? parts.map(() => 0n)
        : allocate(money(tax, input.currency), weights).map((m) => m.minor);
    return {
      baseMinor: base,
      taxMinor: tax,
      components: parts.map((c, i) => ({
        component: c.component,
        rateBp: c.rateBp,
        amountMinor: shares[i],
      })),
    };
  });

  const baseMinor = lines.reduce((s, l) => s + l.baseMinor, 0n);
  const taxMinor = lines.reduce((s, l) => s + l.taxMinor, 0n);
  return { lines, baseMinor, taxMinor, grossMinor: baseMinor + taxMinor };
}
