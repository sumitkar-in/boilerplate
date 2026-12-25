import {
  advise,
  forecastPerWeek,
  heavyReturners,
  unusualBills,
  weeklyUnits,
  type BillFact,
} from './insights';

const plan = { coverDays: 30, leadDays: 7 };
const bill = (over: Partial<BillFact>): BillFact => ({
  id: 'b',
  number: 'N',
  date: '2026-12-01',
  partyId: null,
  totalMinor: 1000n,
  discountMinor: 0n,
  cashierId: null,
  returnedOn: null,
  ...over,
});
const rules = { discountPercent: 30, largeBillTimes: 10, minBills: 3 };

describe('demand', () => {
  it('buckets sales into weeks ending today and never below nil', () => {
    expect(
      weeklyUnits(
        [
          { date: '2026-12-25', units: 2 },
          { date: '2026-12-18', units: 3 },
          { date: '2026-12-11', units: -4 },
          { date: '2026-10-01', units: 9 },
        ],
        '2026-12-25',
        3,
      ),
    ).toEqual([0, 3, 2]);
  });

  it('weighs recent weeks more', () => {
    expect(forecastPerWeek([0, 0, 6])).toBe(3);
    expect(forecastPerWeek([6, 0, 0])).toBe(1);
  });

  it('suggests enough for the wait and the cover when stock runs short', () => {
    expect(advise([7, 7], 3, null, plan)).toMatchObject({
      daysLeft: 3,
      suggestedOrder: 34,
      flag: 'reorder',
    });
    expect(advise([7, 7], 100, null, plan).flag).toBe('ok');
  });

  it('honours the reorder level and marks stock that does not sell', () => {
    expect(advise([0, 0], 2, 5, plan).suggestedOrder).toBe(3);
    expect(advise([0, 0], 2, null, plan).flag).toBe('not-selling');
  });
});

describe('unusual', () => {
  it('flags discounts, outsized bills, repeats and same-day returns', () => {
    const found = unusualBills(
      [
        bill({ number: 'plain' }),
        bill({ number: 'cheap', totalMinor: 600n, discountMinor: 400n }),
        bill({ number: 'big', totalMinor: 20_000n }),
        bill({ number: 'twice', partyId: 'p', totalMinor: 1500n }),
        bill({
          number: 'again',
          partyId: 'p',
          totalMinor: 1500n,
        }),
        bill({
          number: 'back',
          totalMinor: 2000n,
          returnedOn: '2026-12-01',
        }),
      ],
      rules,
    ).map((u) => `${u.number}:${u.kind}`);
    expect(found.sort()).toEqual([
      'again:possible-duplicate',
      'back:same-day-return',
      'big:large-bill',
      'cheap:large-discount',
      'twice:possible-duplicate',
    ]);
  });

  it('says nothing about size from too few bills', () => {
    expect(
      unusualBills([bill({}), bill({ totalMinor: 90_000n })], rules),
    ).toEqual([]);
  });

  it('names cashiers whose returns are a large share of their sales', () => {
    const found = heavyReturners(
      new Map([
        ['a', 1000n],
        ['b', 1000n],
      ]),
      new Map([
        ['a', 300n],
        ['b', 100n],
      ]),
      20,
    );
    expect(found.map((f) => f.cashierId)).toEqual(['a']);
  });
});
