import {
  calculateTax,
  applicableComponents,
  TaxRuleError,
  type TaxComponentRate,
} from './tax';

// Neutral names: the archetype has two parts inside a sub-jurisdiction and one integrated part between them.
const SPLIT: TaxComponentRate[] = [
  { component: 'part-a', scope: 'within', rateBp: 900 },
  { component: 'part-b', scope: 'within', rateBp: 900 },
  { component: 'integrated', scope: 'between', rateBp: 1800 },
];
const base = {
  currency: 'INR' as const,
  mode: 'HALF_UP' as const,
  priceInclusive: false,
};

describe('tax calculator', () => {
  it('uses the two parts within a sub-jurisdiction and the integrated one between', () => {
    expect(
      applicableComponents(SPLIT, 'within').map((c) => c.component),
    ).toEqual(['part-a', 'part-b']);
    expect(
      applicableComponents(SPLIT, 'between').map((c) => c.component),
    ).toEqual(['integrated']);
  });

  it('computes exclusive tax at 18% and splits it into equal parts (golden)', () => {
    const r = calculateTax({
      ...base,
      lines: [100000n],
      components: SPLIT,
      supply: 'within',
    });
    expect(r.lines[0].taxMinor).toBe(18000n);
    expect(r.lines[0].components.map((c) => c.amountMinor)).toEqual([
      9000n,
      9000n,
    ]);
    expect(r.grossMinor).toBe(118000n);
    const b = calculateTax({
      ...base,
      lines: [100000n],
      components: SPLIT,
      supply: 'between',
    });
    expect(b.lines[0].components).toEqual([
      { component: 'integrated', rateBp: 1800, amountMinor: 18000n },
    ]);
  });

  it('never rounds the parts on their own: an odd tax gives one part the extra minor unit', () => {
    // 18% of 1.01 (101 minor) = 18.18 -> 18; parts 9 and 9. 18% of 1.05 = 18.9 -> 19: parts 10 and 9, sum exact.
    const r = calculateTax({
      ...base,
      lines: [105n],
      components: SPLIT,
      supply: 'within',
    });
    expect(r.lines[0].taxMinor).toBe(19n);
    const [a, b] = r.lines[0].components.map((c) => c.amountMinor);
    expect(a + b).toBe(19n);
    expect(a - b === 1n || b - a === 1n).toBe(true);
  });

  it('extracts tax from an inclusive price and the two sides add back to the price (golden)', () => {
    const r = calculateTax({
      ...base,
      priceInclusive: true,
      lines: [118000n],
      components: SPLIT,
      supply: 'within',
    });
    expect(r.lines[0].baseMinor).toBe(100000n);
    expect(r.lines[0].taxMinor).toBe(18000n);
    const odd = calculateTax({
      ...base,
      priceInclusive: true,
      lines: [9999n],
      components: SPLIT,
      supply: 'between',
    });
    expect(odd.lines[0].baseMinor + odd.lines[0].taxMinor).toBe(9999n);
  });

  it('gives zero tax and no allocation error for a zero rate or no applicable component', () => {
    const zero = calculateTax({
      ...base,
      lines: [5000n],
      components: [{ component: 'integrated', scope: 'always', rateBp: 0 }],
      supply: 'between',
    });
    expect(zero.taxMinor).toBe(0n);
    expect(zero.grossMinor).toBe(5000n);
    const none = calculateTax({
      ...base,
      lines: [5000n],
      components: [],
      supply: 'within',
    });
    expect(none.taxMinor).toBe(0n);
  });

  it('rounds per the mode and rejects bad input', () => {
    // 5% of 10 minor = 0.5 -> HALF_UP 1, HALF_EVEN 0, DOWN 0
    const c: TaxComponentRate[] = [
      { component: 'x', scope: 'always', rateBp: 500 },
    ];
    expect(
      calculateTax({ ...base, lines: [10n], components: c, supply: 'within' })
        .taxMinor,
    ).toBe(1n);
    expect(
      calculateTax({
        ...base,
        mode: 'HALF_EVEN',
        lines: [10n],
        components: c,
        supply: 'within',
      }).taxMinor,
    ).toBe(0n);
    expect(() =>
      calculateTax({ ...base, lines: [], components: c, supply: 'within' }),
    ).toThrow(TaxRuleError);
    expect(() =>
      calculateTax({ ...base, lines: [0n], components: c, supply: 'within' }),
    ).toThrow(TaxRuleError);
    expect(() =>
      calculateTax({
        ...base,
        lines: [5n],
        components: [{ component: 'x', scope: 'always', rateBp: 1.5 }],
        supply: 'within',
      }),
    ).toThrow(TaxRuleError);
  });

  it('keeps parts summing to the total across many amounts and modes (property)', () => {
    let seed = 7;
    const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648);
    for (const mode of ['HALF_UP', 'HALF_EVEN', 'DOWN', 'UP'] as const) {
      for (let i = 0; i < 200; i++) {
        const amount = BigInt((next() % 10_000_000) + 1);
        const priceInclusive = next() % 2 === 0;
        const r = calculateTax({
          ...base,
          mode,
          priceInclusive,
          lines: [amount],
          components: SPLIT,
          supply: 'within',
        });
        const l = r.lines[0];
        expect(l.components.reduce((s, c) => s + c.amountMinor, 0n)).toBe(
          l.taxMinor,
        );
        if (priceInclusive) expect(l.baseMinor + l.taxMinor).toBe(amount);
        expect(r.grossMinor).toBe(r.baseMinor + r.taxMinor);
      }
    }
  });
});
