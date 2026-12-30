import {
  AssetRuleError,
  addMonths,
  depreciationFor,
  disposalJournal,
  disposalResult,
  validateAsset,
  type DepreciableAsset,
} from './depreciation';

const slm: DepreciableAsset = {
  method: 'slm',
  costMinor: 1_200_000n,
  salvageMinor: 0n,
  startDate: '2026-01-01',
  lifeMonths: 12,
  rateBp: null,
  depreciatedMinor: 0n,
  depreciatedThrough: null,
  currency: 'INR',
  yearStartMonth: 1,
};

/** Runs month ends one after another, the way the depreciation run does. */
function runThrough(
  a: DepreciableAsset,
  ends: string[],
  mode: 'HALF_UP' | 'HALF_EVEN' = 'HALF_UP',
): bigint[] {
  const out: bigint[] = [];
  let cur = { ...a };
  for (const end of ends) {
    const amount = depreciationFor(cur, end, mode);
    out.push(amount);
    cur = {
      ...cur,
      depreciatedMinor: cur.depreciatedMinor + amount,
      depreciatedThrough: end,
    };
  }
  return out;
}
const monthEnds = (year: number, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => {
    const m = from + i;
    const d = new Date(Date.UTC(year, m, 0)).getUTCDate();
    return `${year}-${String(m).padStart(2, '0')}-${d}`;
  });

describe('dates', () => {
  it('adds months, landing on the last day when the day does not exist', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonths('2026-03-15', 12)).toBe('2027-03-15');
  });
});

describe('straight line', () => {
  it('spreads a year over the days and adds up to exactly cost less salvage', () => {
    const amounts = runThrough(slm, monthEnds(2026, 1, 12));
    expect(amounts.reduce((s, x) => s + x, 0n)).toBe(1_200_000n);
    expect(amounts[0]).toBe((1_200_000n * 31n) / 365n);
  });

  it('keeps nothing after the life is over', () => {
    const amounts = runThrough(slm, [...monthEnds(2026, 1, 12), '2027-01-31']);
    expect(amounts.at(-1)).toBe(0n);
  });

  it('starts part way through a month', () => {
    const late = { ...slm, startDate: '2026-01-16' };
    const [jan] = runThrough(late, ['2026-01-31']);
    // 16 days of a 365-day life.
    expect(jan).toBe((1_200_000n * 16n) / 365n);
  });

  it('does nothing before the start date and honours salvage', () => {
    expect(
      depreciationFor(
        { ...slm, startDate: '2026-06-01' },
        '2026-05-31',
        'HALF_UP',
      ),
    ).toBe(0n);
    const withSalvage = { ...slm, salvageMinor: 200_000n };
    const total = runThrough(withSalvage, monthEnds(2026, 1, 12)).reduce(
      (s, x) => s + x,
      0n,
    );
    expect(total).toBe(1_000_000n);
  });

  it('is the same whether run monthly or in one go', () => {
    const oneGo = depreciationFor(slm, '2026-06-30', 'HALF_UP');
    const monthly = runThrough(slm, monthEnds(2026, 1, 6)).reduce(
      (s, x) => s + x,
      0n,
    );
    expect(monthly).toBe(oneGo);
  });
});

describe('written down value', () => {
  const wdv: DepreciableAsset = {
    ...slm,
    method: 'wdv',
    lifeMonths: null,
    rateBp: 1_500,
    salvageMinor: 100_000n,
  };

  it('comes to the same whether run monthly, quarterly or once a year', () => {
    const car = {
      ...wdv,
      costMinor: 10_000_000n,
      salvageMinor: 0n,
      rateBp: 4_000,
    };
    const total = (ends: string[]) =>
      runThrough(car, ends).reduce((s, x) => s + x, 0n);
    // 40% of 100,000.00; charging what was left each month gave 33,423.88.
    expect(total(['2026-12-31'])).toBe(4_000_000n);
    expect(total(monthEnds(2026, 1, 12))).toBe(4_000_000n);
    expect(total(['2026-03-31', '2026-06-30', '2026-12-31'])).toBe(4_000_000n);
    // The second year is charged on what the first left.
    expect(total([...monthEnds(2026, 1, 12), '2027-12-31'])).toBe(6_400_000n);
    expect(total(['2027-12-31'])).toBe(6_400_000n);
  });

  it('starts a new value when the financial year turns', () => {
    const car = {
      ...wdv,
      costMinor: 10_000_000n,
      salvageMinor: 0n,
      startDate: '2025-10-01',
      yearStartMonth: 4,
    };
    // 182 of 365 days at 15%, then a full year on the rest.
    const [first, second] = runThrough(car, ['2026-03-31', '2027-03-31']);
    expect(first).toBe(747_945n);
    expect(second).toBe(1_387_808n);
  });

  it('goes on from a value taken over or written down', () => {
    const car = {
      ...wdv,
      costMinor: 10_000_000n,
      salvageMinor: 0n,
      depreciatedMinor: 2_000_000n,
      rebasedMinor: 2_000_000n,
    };
    expect(depreciationFor(car, '2026-12-31', 'HALF_UP')).toBe(1_200_000n);
    const impaired = {
      ...car,
      depreciatedMinor: 6_000_000n,
      rebasedMinor: 6_000_000n,
      rebasedFrom: '2026-07-01',
      depreciatedThrough: '2026-06-30',
    };
    // 184 of 365 days on the 40,000.00 that is left.
    expect(depreciationFor(impaired, '2026-12-31', 'HALF_UP')).toBe(302_466n);
  });

  it('takes a share of the value at the start of the year', () => {
    const [jan] = runThrough(wdv, ['2026-01-31']);
    expect(jan).toBe(
      (1_200_000n * 1_500n * 31n * 2n + 10_000n * 365n) / (10_000n * 365n * 2n),
    );
  });

  it('never goes below salvage', () => {
    const total = runThrough(wdv, monthEnds(2026, 1, 12))
      .concat(
        runThrough(
          {
            ...wdv,
            depreciatedMinor: 1_099_990n,
            rebasedMinor: 1_099_990n,
            rebasedFrom: '2027-01-01',
            depreciatedThrough: '2026-12-31',
          },
          ['2027-01-31'],
        ),
      )
      .reduce((s, x) => s + x, 0n);
    expect(total).toBeLessThanOrEqual(1_100_000n);
    const near = depreciationFor(
      {
        ...wdv,
        depreciatedMinor: 1_099_990n,
        rebasedMinor: 1_099_990n,
        rebasedFrom: '2027-01-01',
        depreciatedThrough: '2026-12-31',
      },
      '2027-01-31',
      'HALF_UP',
    );
    expect(near).toBe(10n);
  });

  it('uses the length of the year the period ends in', () => {
    const leap = depreciationFor(
      { ...wdv, startDate: '2024-01-01' },
      '2024-01-31',
      'HALF_UP',
    );
    const plain = depreciationFor(
      { ...wdv, startDate: '2026-01-01' },
      '2026-01-31',
      'HALF_UP',
    );
    expect(leap).toBeLessThan(plain);
  });

  it('honours the rounding mode', () => {
    const tiny = { ...wdv, costMinor: 1_000n, salvageMinor: 0n, rateBp: 1_250 };
    const up = depreciationFor(tiny, '2026-01-31', 'HALF_UP');
    const down = depreciationFor(tiny, '2026-01-31', 'DOWN');
    expect(up).toBeGreaterThanOrEqual(down);
  });
});

describe('rules', () => {
  const ok = {
    method: 'slm' as const,
    costMinor: 100n,
    salvageMinor: 0n,
    lifeMonths: 12,
    rateBp: null,
  };

  it('refuses nonsense', () => {
    expect(() => validateAsset({ ...ok, costMinor: 0n })).toThrow(
      AssetRuleError,
    );
    expect(() => validateAsset({ ...ok, salvageMinor: 101n })).toThrow(
      /salvage/,
    );
    expect(() => validateAsset({ ...ok, lifeMonths: null })).toThrow(/life/);
    expect(() =>
      validateAsset({ ...ok, method: 'wdv', lifeMonths: null }),
    ).toThrow(/rate/);
    expect(() =>
      validateAsset({ ...ok, method: 'wdv', lifeMonths: null, rateBp: 10_001 }),
    ).toThrow(/rate/);
    expect(() => validateAsset(ok)).not.toThrow();
  });
});

describe('disposal', () => {
  const ledgers = {
    assetLedgerId: 'asset',
    accumulatedLedgerId: 'acc',
    proceedsLedgerId: 'bank',
    gainLossLedgerId: 'gl',
  };
  const sum = (lines: Array<{ side: string; minor: bigint }>, side: string) =>
    lines.filter((l) => l.side === side).reduce((s, l) => s + l.minor, 0n);

  it('finds a gain above book value and a loss below it', () => {
    expect(disposalResult(1_000n, 400n, 700n)).toEqual({
      bookValueMinor: 600n,
      gainLossMinor: 100n,
    });
    expect(disposalResult(1_000n, 400n, 500n).gainLossMinor).toBe(-100n);
  });

  it('always balances: a sale at a gain, at a loss, and a scrap', () => {
    for (const proceeds of [700n, 500n, 0n]) {
      const lines = disposalJournal({
        costMinor: 1_000n,
        depreciatedMinor: 400n,
        proceedsMinor: proceeds,
        ...ledgers,
      });
      expect(sum(lines, 'debit')).toBe(sum(lines, 'credit'));
    }
    const scrap = disposalJournal({
      costMinor: 1_000n,
      depreciatedMinor: 400n,
      proceedsMinor: 0n,
      ...ledgers,
    });
    expect(scrap.find((l) => l.ledgerId === 'gl')).toEqual({
      ledgerId: 'gl',
      side: 'debit',
      minor: 600n,
    });
  });

  it('refuses negative proceeds', () => {
    expect(() => disposalResult(1_000n, 0n, -1n)).toThrow(AssetRuleError);
  });
});
