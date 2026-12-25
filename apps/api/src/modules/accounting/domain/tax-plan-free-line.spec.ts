import { planDocumentTax } from './tax-plan';

const gst = {
  taxCodeId: 'code',
  credit: 'recoverable' as const,
  components: [
    {
      rateId: 'r',
      component: 'integrated',
      scope: 'always',
      label: 'Integrated',
      rateBp: 1800,
    },
  ],
};

describe('planDocumentTax with a free line', () => {
  it('leaves the free line untaxed and keeps the numbering of the others', () => {
    const plan = planDocumentTax({
      currency: 'INR',
      items: [
        { amount: 0n, tax: gst as never },
        { amount: 1000n, tax: gst as never },
      ],
      supply: 'between',
      direction: 'output',
      priceInclusive: false,
      mode: 'HALF_UP',
    });
    expect(plan.itemAmounts).toEqual([0n, 1000n]);
    expect(plan.taxLines.map((l) => l.itemNo)).toEqual([2]);
  });
});
