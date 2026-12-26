import { noteTax, NoteRuleError } from './note';
import type { TaxLineDraft } from './voucher';

const line = (amountMinor: bigint): TaxLineDraft => ({
  itemNo: 1,
  taxCodeId: 'c',
  rateId: 'r',
  component: 'part-a',
  label: 'A',
  rateBp: 900,
  supply: 'within',
  direction: 'output',
  recoverable: 'none',
  baseMinor: 100n,
  amountMinor,
  ledgerId: 'l',
});

describe('noteTax', () => {
  it('adds up to the original tax however the item is split', () => {
    let taken = 0n;
    let tax = 0n;
    for (const amount of [33n, 33n, 34n]) {
      tax += noteTax({
        itemTaxable: 100n,
        taken,
        amount,
        original: [line(10n)],
      })[0].amountMinor;
      taken += amount;
    }
    expect(tax).toBe(10n);
  });

  it('refuses more than is left', () => {
    expect(() =>
      noteTax({ itemTaxable: 100n, taken: 80n, amount: 21n, original: [] }),
    ).toThrow(NoteRuleError);
  });
});
