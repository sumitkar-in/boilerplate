import { GST_SETOFF_RULES } from '../rules/returns/setoff';
import { noTax, setOff } from './gst-setoff';

const rules = GST_SETOFF_RULES.resolve('accounting.gst.setoff', '2026-06-30')
  .data as Parameters<typeof setOff>[2];

describe('GST set-off', () => {
  it('uses integrated credit first and never crosses central and state', () => {
    const r = setOff(
      { ...noTax(), igst: 100n, cgst: 100n, sgst: 100n },
      { ...noTax(), igst: 150n, cgst: 80n },
      rules,
    );
    expect(r.used).toEqual([
      { credit: 'igst', liability: 'igst', minor: 100n },
      { credit: 'igst', liability: 'cgst', minor: 50n },
      { credit: 'cgst', liability: 'cgst', minor: 50n },
    ]);
    expect(r.cash).toMatchObject({ cgst: 0n, sgst: 100n });
    expect(r.carried.cgst).toBe(30n);
  });
});
