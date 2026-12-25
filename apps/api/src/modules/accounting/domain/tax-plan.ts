import type { CurrencyCode, RoundingMode } from '../../../core/money';
import { calculateTax, type Supply, type TaxComponentRate } from './tax';

export type TaxDirection = 'output' | 'input';
/** Which ledger family a tax line posts to: owed tax, claimable input tax, or input tax that is a cost. */
export type TaxTreatment = 'payable' | 'recoverable' | 'blocked';
/** The credit rule for a rate class. */
export type CreditTreatment = 'recoverable' | 'blocked';

/** A tax code's components in force on the document date, with the rate row each came from. */
export interface PlanComponent extends TaxComponentRate {
  rateId: string;
  label: string;
}

export interface PlanItem {
  /** The amount entered: the base when prices are exclusive, the gross when inclusive. */
  amount: bigint;
  /** Absent for an untaxed item. */
  tax?: {
    taxCodeId: string;
    components: readonly PlanComponent[];
    /** Used for input tax only: whether the tax can be claimed. */
    credit: CreditTreatment;
  };
}

export interface PlannedTaxLine {
  itemNo: number;
  taxCodeId: string;
  rateId: string;
  component: string;
  label: string;
  rateBp: number;
  supply: Supply;
  direction: TaxDirection;
  recoverable: 'full' | 'blocked' | 'none';
  treatment: TaxTreatment;
  roundingMode: RoundingMode;
  baseMinor: bigint;
  amountMinor: bigint;
}

export interface DocumentTaxPlan {
  /** What to post to each item's own ledger: the amount entered, or the net after extracting inclusive tax. */
  itemAmounts: bigint[];
  taxLines: PlannedTaxLine[];
}

/** Tax for every taxed item of a document, one calculation per item. Pure; the service resolves the rates. */
export function planDocumentTax(a: {
  currency: CurrencyCode;
  items: readonly PlanItem[];
  supply: Supply;
  direction: TaxDirection;
  priceInclusive: boolean;
  mode: RoundingMode;
}): DocumentTaxPlan {
  const itemAmounts: bigint[] = [];
  const taxLines: PlannedTaxLine[] = [];
  a.items.forEach((item, i) => {
    // A free line carries no tax but keeps its position, which tax rows are numbered by.
    if (!item.tax || item.amount === 0n) {
      itemAmounts.push(item.amount);
      return;
    }
    const calc = calculateTax({
      currency: a.currency,
      lines: [item.amount],
      components: item.tax.components,
      supply: a.supply,
      priceInclusive: a.priceInclusive,
      mode: a.mode,
    });
    const line = calc.lines[0];
    itemAmounts.push(line.baseMinor);
    const byComponent = new Map(
      item.tax.components.map((c) => [c.component, c]),
    );
    for (const part of line.components) {
      const c = byComponent.get(part.component)!;
      taxLines.push({
        itemNo: i + 1,
        taxCodeId: item.tax.taxCodeId,
        rateId: c.rateId,
        component: part.component,
        label: c.label,
        rateBp: part.rateBp,
        supply: a.supply,
        direction: a.direction,
        recoverable:
          a.direction === 'output'
            ? 'none'
            : item.tax.credit === 'recoverable'
              ? 'full'
              : 'blocked',
        treatment: a.direction === 'output' ? 'payable' : item.tax.credit,
        roundingMode: a.mode,
        baseMinor: line.baseMinor,
        amountMinor: part.amountMinor,
      });
    }
  });
  return { itemAmounts, taxLines };
}

export interface ComponentTotal {
  component: string;
  label: string;
  treatment: TaxTreatment;
  amountMinor: bigint;
}

/**
 * Total tax per component and treatment across the document, in first-seen order: one voucher line each.
 * A document can hold claimable and blocked input tax for the same component (different tax codes).
 */
export function totalsByComponent(
  lines: readonly PlannedTaxLine[],
): ComponentTotal[] {
  const out = new Map<string, ComponentTotal>();
  for (const l of lines) {
    const key = `${l.component}\u0000${l.treatment}`;
    const hit = out.get(key);
    if (hit) hit.amountMinor += l.amountMinor;
    else
      out.set(key, {
        component: l.component,
        label: l.label,
        treatment: l.treatment,
        amountMinor: l.amountMinor,
      });
  }
  return [...out.values()];
}
