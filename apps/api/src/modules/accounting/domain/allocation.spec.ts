import {
  AllocationRuleError,
  allocationDate,
  assertFits,
  fifoAllocate,
  withReversals,
} from './allocation';

const bill = (id: string, outstanding: bigint) => ({ id, outstanding });
const sum = (xs: { amount: bigint }[]) => xs.reduce((a, x) => a + x.amount, 0n);

describe('fifoAllocate', () => {
  it('fills the oldest bills first and leaves the rest on account', () => {
    const r = fifoAllocate(1000n, [
      bill('a', 300n),
      bill('b', 500n),
      bill('c', 400n),
    ]);
    expect(r.allocations).toEqual([
      { billId: 'a', amount: 300n },
      { billId: 'b', amount: 500n },
      { billId: 'c', amount: 200n },
    ]);
    expect(r.remainder).toBe(0n);
  });

  it('a settlement larger than everything outstanding allocates all and keeps the remainder', () => {
    const r = fifoAllocate(5000n, [bill('a', 300n), bill('b', 500n)]);
    expect(sum(r.allocations)).toBe(800n);
    expect(r.remainder).toBe(4200n);
  });

  it('part-pays the first bill when the settlement is small', () => {
    expect(
      fifoAllocate(100n, [bill('a', 300n), bill('b', 500n)]).allocations,
    ).toEqual([{ billId: 'a', amount: 100n }]);
  });

  it('skips settled bills and handles no bills or nothing to allocate', () => {
    expect(
      fifoAllocate(100n, [bill('a', 0n), bill('b', 60n)]).allocations,
    ).toEqual([{ billId: 'b', amount: 60n }]);
    expect(fifoAllocate(100n, [])).toEqual({
      allocations: [],
      remainder: 100n,
    });
    expect(fifoAllocate(0n, [bill('a', 5n)])).toEqual({
      allocations: [],
      remainder: 0n,
    });
    expect(() => fifoAllocate(-1n, [])).toThrow(AllocationRuleError);
  });

  it('total allocated is the smaller of the unapplied amount and the total outstanding (seeded property)', () => {
    let seed = 7;
    const next = (n: number) => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed % n;
    };
    for (let i = 0; i < 300; i++) {
      const bills = Array.from({ length: next(8) }, (_, k) =>
        bill(
          `b${k}`,
          BigInt(next(10_000) + 1) * BigInt(1 + next(1_000_000_000)),
        ),
      );
      const unapplied = BigInt(next(10_000)) * BigInt(1 + next(1_000_000_000));
      const totalOutstanding = bills.reduce((a, b) => a + b.outstanding, 0n);
      const r = fifoAllocate(unapplied, bills);
      const expected =
        unapplied < totalOutstanding ? unapplied : totalOutstanding;
      expect(sum(r.allocations)).toBe(expected);
      expect(r.remainder).toBe(unapplied - expected);
      for (const a of r.allocations) {
        const b = bills.find((x) => x.id === a.billId)!;
        expect(a.amount > 0n && a.amount <= b.outstanding).toBe(true);
      }
    }
  });

  it('stays exact beyond 2^53', () => {
    const big = 9_007_199_254_740_993n;
    const r = fifoAllocate(big + 5n, [bill('a', big), bill('b', 100n)]);
    expect(r.allocations).toEqual([
      { billId: 'a', amount: big },
      { billId: 'b', amount: 5n },
    ]);
  });
});

describe('assertFits', () => {
  it('accepts an amount that fits both sides, including exactly', () => {
    expect(() => assertFits(100n, 100n, 100n)).not.toThrow();
    expect(() => assertFits(1n, 100n, 100n)).not.toThrow();
  });
  it('rejects zero, negative, over the bill and over the line', () => {
    expect(() => assertFits(0n, 100n, 100n)).toThrow(/greater than zero/);
    expect(() => assertFits(-5n, 100n, 100n)).toThrow(AllocationRuleError);
    expect(() => assertFits(101n, 100n, 500n)).toThrow(
      /outstanding on the bill/,
    );
    expect(() => assertFits(101n, 500n, 100n)).toThrow(/unapplied/);
  });
});

describe('allocationDate', () => {
  it('is the later of the bill and the settlement date', () => {
    expect(allocationDate('2026-06-01', '2026-06-10')).toBe('2026-06-10');
    expect(allocationDate('2026-06-10', '2026-06-01')).toBe('2026-06-10');
    expect(allocationDate('2026-06-05', '2026-06-05')).toBe('2026-06-05');
  });
});

describe('withReversals', () => {
  const at = (n: number) => new Date(2026, 0, n);
  const rows = [
    { id: 'a', reversalOfId: null, createdAt: at(1) },
    { id: 'b', reversalOfId: null, createdAt: at(2) },
    { id: 'r', reversalOfId: 'a', createdAt: at(3) },
  ];
  it('lists the originals and marks the undone one with when it was undone', () => {
    const out = withReversals(rows);
    expect(out.map((r) => r.id)).toEqual(['a', 'b']);
    expect(out[0]).toMatchObject({ undoable: false, reversedAt: at(3) });
    expect(out[1]).toMatchObject({ undoable: true, reversedAt: null });
  });
  it('does not list a reversal on its own, and handles no rows', () => {
    expect(withReversals(rows).some((r) => r.id === 'r')).toBe(false);
    expect(withReversals([])).toEqual([]);
  });
});
