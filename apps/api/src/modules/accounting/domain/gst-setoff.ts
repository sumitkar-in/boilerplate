import type { TaxHead } from '../rules/returns/gstr';
import type { SetOffData } from '../rules/returns/setoff';

export type Heads = Record<TaxHead, bigint>;
export const noTax = (): Heads => ({ igst: 0n, cgst: 0n, sgst: 0n, cess: 0n });

export interface Utilisation {
  credit: TaxHead;
  liability: TaxHead;
  minor: bigint;
}

/**
 * Which credit pays which liability, and what is left to pay in cash. Reverse charge is always cash and never
 * enters here.
 */
export function setOff(liability: Heads, credit: Heads, rules: SetOffData) {
  const due = { ...liability };
  const left = { ...credit };
  const used: Utilisation[] = [];
  for (const step of rules.order) {
    for (const head of step.pays) {
      const minor =
        left[step.credit] < due[head] ? left[step.credit] : due[head];
      if (minor <= 0n) continue;
      left[step.credit] -= minor;
      due[head] -= minor;
      used.push({ credit: step.credit, liability: head, minor });
    }
  }
  return { used, cash: due, carried: left };
}
