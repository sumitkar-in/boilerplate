import { calculateTax, type TaxComponentRate } from './tax';
import type { RoundingMode } from '../../../core/money';

// Golden fixtures for the split-consumption archetype (TAX.md A1). Every expected value is worked by hand:
// tax = round(base x rate); the two parts of a split rate are an exact allocation of the line tax.
const slab = (pct: number): TaxComponentRate[] => [
  { component: 'part-a', scope: 'within', rateBp: (pct * 100) / 2 },
  { component: 'part-b', scope: 'within', rateBp: (pct * 100) / 2 },
  { component: 'integrated', scope: 'between', rateBp: pct * 100 },
];

type Golden = {
  name: string;
  pct: number;
  supply: 'within' | 'between';
  inclusive: boolean;
  mode: RoundingMode;
  lines: bigint[];
  tax: bigint[];
  parts: bigint[][];
};

const CASES: Golden[] = [
  {
    name: 'zero slab within',
    pct: 0,
    supply: 'within',
    inclusive: false,
    mode: 'HALF_UP',
    lines: [100000n],
    tax: [0n],
    parts: [[0n, 0n]],
  },
  {
    name: 'zero slab between',
    pct: 0,
    supply: 'between',
    inclusive: false,
    mode: 'HALF_UP',
    lines: [100000n],
    tax: [0n],
    parts: [[0n]],
  },
  {
    name: '5% exclusive within',
    pct: 5,
    supply: 'within',
    inclusive: false,
    mode: 'HALF_UP',
    lines: [100000n],
    tax: [5000n],
    parts: [[2500n, 2500n]],
  },
  {
    name: '5% exclusive between',
    pct: 5,
    supply: 'between',
    inclusive: false,
    mode: 'HALF_UP',
    lines: [100000n],
    tax: [5000n],
    parts: [[5000n]],
  },
  {
    name: '18% exclusive within',
    pct: 18,
    supply: 'within',
    inclusive: false,
    mode: 'HALF_UP',
    lines: [100000n],
    tax: [18000n],
    parts: [[9000n, 9000n]],
  },
  {
    name: '18% exclusive between',
    pct: 18,
    supply: 'between',
    inclusive: false,
    mode: 'HALF_UP',
    lines: [100000n],
    tax: [18000n],
    parts: [[18000n]],
  },
  {
    name: '40% exclusive within',
    pct: 40,
    supply: 'within',
    inclusive: false,
    mode: 'HALF_UP',
    lines: [100000n],
    tax: [40000n],
    parts: [[20000n, 20000n]],
  },
  {
    name: '40% exclusive between',
    pct: 40,
    supply: 'between',
    inclusive: false,
    mode: 'HALF_UP',
    lines: [100000n],
    tax: [40000n],
    parts: [[40000n]],
  },
  {
    name: 'tiny amount rounds to zero',
    pct: 5,
    supply: 'between',
    inclusive: false,
    mode: 'HALF_UP',
    lines: [9n],
    tax: [0n],
    parts: [[0n]],
  },
  {
    name: 'half rounds up',
    pct: 5,
    supply: 'between',
    inclusive: false,
    mode: 'HALF_UP',
    lines: [10n],
    tax: [1n],
    parts: [[1n]],
  },
  {
    name: 'half rounds to even (down)',
    pct: 5,
    supply: 'between',
    inclusive: false,
    mode: 'HALF_EVEN',
    lines: [10n],
    tax: [0n],
    parts: [[0n]],
  },
  {
    name: 'half rounds to even (up)',
    pct: 5,
    supply: 'between',
    inclusive: false,
    mode: 'HALF_EVEN',
    lines: [30n],
    tax: [2n],
    parts: [[2n]],
  },
  {
    name: 'odd tax: extra unit goes to one part',
    pct: 18,
    supply: 'within',
    inclusive: false,
    mode: 'HALF_UP',
    lines: [105n],
    tax: [19n],
    parts: [[10n, 9n]],
  },
  {
    name: 'odd tax of 1.01',
    pct: 18,
    supply: 'within',
    inclusive: false,
    mode: 'HALF_UP',
    lines: [101n],
    tax: [18n],
    parts: [[9n, 9n]],
  },
  {
    name: 'mixed lines are taxed per line',
    pct: 18,
    supply: 'between',
    inclusive: false,
    mode: 'HALF_UP',
    lines: [100000n, 5000n, 105n],
    tax: [18000n, 900n, 19n],
    parts: [[18000n], [900n], [19n]],
  },
  {
    name: 'many small lines round per line',
    pct: 5,
    supply: 'between',
    inclusive: false,
    mode: 'HALF_UP',
    lines: [10n, 10n, 10n],
    tax: [1n, 1n, 1n],
    parts: [[1n], [1n], [1n]],
  },
  {
    name: '5% inclusive within',
    pct: 5,
    supply: 'within',
    inclusive: true,
    mode: 'HALF_UP',
    lines: [105000n],
    tax: [5000n],
    parts: [[2500n, 2500n]],
  },
  {
    name: '18% inclusive within',
    pct: 18,
    supply: 'within',
    inclusive: true,
    mode: 'HALF_UP',
    lines: [118000n],
    tax: [18000n],
    parts: [[9000n, 9000n]],
  },
  {
    name: '18% inclusive between',
    pct: 18,
    supply: 'between',
    inclusive: true,
    mode: 'HALF_UP',
    lines: [118000n],
    tax: [18000n],
    parts: [[18000n]],
  },
  {
    name: '40% inclusive between',
    pct: 40,
    supply: 'between',
    inclusive: true,
    mode: 'HALF_UP',
    lines: [140000n],
    tax: [40000n],
    parts: [[40000n]],
  },
  {
    name: 'inclusive price that does not divide',
    pct: 18,
    supply: 'between',
    inclusive: true,
    mode: 'HALF_UP',
    lines: [100000n],
    tax: [15254n],
    parts: [[15254n]],
  },
  {
    name: 'zero slab inclusive',
    pct: 0,
    supply: 'within',
    inclusive: true,
    mode: 'HALF_UP',
    lines: [100000n],
    tax: [0n],
    parts: [[0n, 0n]],
  },
];

describe('tax golden fixtures (sample split-consumption pack)', () => {
  it('keeps at least 20 golden cases', () => {
    expect(CASES.length).toBeGreaterThanOrEqual(20);
  });

  it.each(CASES)('$name', (c) => {
    const r = calculateTax({
      currency: 'INR',
      mode: c.mode,
      priceInclusive: c.inclusive,
      supply: c.supply,
      lines: c.lines,
      components: slab(c.pct),
    });
    expect(r.lines.map((l) => l.taxMinor)).toEqual(c.tax);
    expect(r.lines.map((l) => l.components.map((p) => p.amountMinor))).toEqual(
      c.parts,
    );
    // Invariants for every case: parts add to the line tax, base plus tax is gross.
    for (const l of r.lines) {
      expect(l.components.reduce((s, p) => s + p.amountMinor, 0n)).toBe(
        l.taxMinor,
      );
    }
    expect(r.baseMinor + r.taxMinor).toBe(r.grossMinor);
    const sum = c.lines.reduce((s, x) => s + x, 0n);
    expect(c.inclusive ? r.grossMinor : r.baseMinor).toBe(sum);
  });
});
