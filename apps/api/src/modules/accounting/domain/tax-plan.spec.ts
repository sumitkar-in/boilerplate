import {
  planDocumentTax,
  totalsByComponent,
  type PlanComponent,
} from './tax-plan';

const COMPONENTS: PlanComponent[] = [
  {
    component: 'part-a',
    scope: 'within',
    rateBp: 900,
    rateId: 'ra',
    label: 'Central',
  },
  {
    component: 'part-b',
    scope: 'within',
    rateBp: 900,
    rateId: 'rb',
    label: 'State',
  },
  {
    component: 'integrated',
    scope: 'between',
    rateBp: 1800,
    rateId: 'ri',
    label: 'Integrated',
  },
];
const tax = {
  taxCodeId: 'c18',
  components: COMPONENTS,
  credit: 'recoverable' as const,
};
const base = {
  currency: 'INR' as const,
  priceInclusive: false,
  mode: 'HALF_UP' as const,
  direction: 'output' as const,
};

describe('document tax plan', () => {
  it('passes an untaxed item through and makes no tax line for it', () => {
    const p = planDocumentTax({
      ...base,
      supply: 'within',
      items: [{ amount: 5000n }],
    });
    expect(p).toEqual({ itemAmounts: [5000n], taxLines: [] });
  });

  it('plans output tax per item and component, numbered from 1', () => {
    const p = planDocumentTax({
      ...base,
      supply: 'within',
      items: [
        { amount: 100000n, tax },
        { amount: 2000n },
        { amount: 50000n, tax },
      ],
    });
    expect(p.itemAmounts).toEqual([100000n, 2000n, 50000n]);
    expect(
      p.taxLines.map((l) => [l.itemNo, l.component, l.amountMinor]),
    ).toEqual([
      [1, 'part-a', 9000n],
      [1, 'part-b', 9000n],
      [3, 'part-a', 4500n],
      [3, 'part-b', 4500n],
    ]);
    expect(p.taxLines[0]).toMatchObject({
      direction: 'output',
      recoverable: 'none',
      treatment: 'payable',
      roundingMode: 'HALF_UP',
      supply: 'within',
      rateId: 'ra',
      rateBp: 900,
      baseMinor: 100000n,
    });
    expect(totalsByComponent(p.taxLines)).toEqual([
      {
        component: 'part-a',
        label: 'Central',
        treatment: 'payable',
        amountMinor: 13500n,
      },
      {
        component: 'part-b',
        label: 'State',
        treatment: 'payable',
        amountMinor: 13500n,
      },
    ]);
  });

  it('uses the integrated component between sub-jurisdictions and marks input tax recoverable', () => {
    const p = planDocumentTax({
      ...base,
      direction: 'input',
      supply: 'between',
      items: [{ amount: 100000n, tax }],
    });
    expect(p.taxLines).toHaveLength(1);
    expect(p.taxLines[0]).toMatchObject({
      component: 'integrated',
      amountMinor: 18000n,
      direction: 'input',
      recoverable: 'full',
      treatment: 'recoverable',
    });
  });

  it('marks input tax blocked and keeps it apart from claimable tax of the same component', () => {
    const p = planDocumentTax({
      ...base,
      direction: 'input',
      supply: 'within',
      items: [
        { amount: 100000n, tax },
        { amount: 100000n, tax: { ...tax, credit: 'blocked' } },
      ],
    });
    expect(
      p.taxLines.map((l) => [l.itemNo, l.component, l.recoverable]),
    ).toEqual([
      [1, 'part-a', 'full'],
      [1, 'part-b', 'full'],
      [2, 'part-a', 'blocked'],
      [2, 'part-b', 'blocked'],
    ]);
    expect(
      totalsByComponent(p.taxLines).map((t) => [
        t.component,
        t.treatment,
        t.amountMinor,
      ]),
    ).toEqual([
      ['part-a', 'recoverable', 9000n],
      ['part-b', 'recoverable', 9000n],
      ['part-a', 'blocked', 9000n],
      ['part-b', 'blocked', 9000n],
    ]);
  });

  it('rounds with the mode it is given and says which one it used', () => {
    // 5 percent of 10 minor units is 0.5: half-up gives 1, half-even gives 0.
    const five: PlanComponent[] = [
      {
        component: 'only',
        scope: 'always',
        rateBp: 500,
        rateId: 'r5',
        label: 'Tax',
      },
    ];
    const plan = (mode: 'HALF_UP' | 'HALF_EVEN') =>
      planDocumentTax({
        ...base,
        mode,
        supply: 'within',
        items: [
          {
            amount: 10n,
            tax: { taxCodeId: 'c5', components: five, credit: 'recoverable' },
          },
        ],
      });
    expect(plan('HALF_UP').taxLines[0]).toMatchObject({
      amountMinor: 1n,
      roundingMode: 'HALF_UP',
    });
    expect(plan('HALF_EVEN').taxLines[0]).toMatchObject({
      amountMinor: 0n,
      roundingMode: 'HALF_EVEN',
    });
  });

  it('posts the net amount for inclusive prices so net plus tax equals what was entered', () => {
    const p = planDocumentTax({
      ...base,
      priceInclusive: true,
      supply: 'within',
      items: [{ amount: 118000n, tax }],
    });
    expect(p.itemAmounts).toEqual([100000n]);
    expect(p.taxLines.reduce((s, l) => s + l.amountMinor, 0n)).toBe(18000n);
  });

  it('records zero-rated components with a zero amount', () => {
    const zero: PlanComponent[] = [
      {
        component: 'integrated',
        scope: 'always',
        rateBp: 0,
        rateId: 'r0',
        label: 'Integrated',
      },
    ];
    const p = planDocumentTax({
      ...base,
      supply: 'between',
      items: [{ amount: 7000n, tax: { taxCodeId: 'c0', components: zero } }],
    });
    expect(p.itemAmounts).toEqual([7000n]);
    expect(p.taxLines.map((l) => l.amountMinor)).toEqual([0n]);
  });
});
