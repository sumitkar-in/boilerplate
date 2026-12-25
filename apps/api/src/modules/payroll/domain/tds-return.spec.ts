import { quarterMonths, unmatched } from './tds-return';

describe('salary tax return', () => {
  it('counts quarters from the start of the tax year, across the new year', () => {
    expect(quarterMonths(2026, 4, 1)).toEqual([
      '2026-04',
      '2026-05',
      '2026-06',
    ]);
    expect(quarterMonths(2026, 4, 4)).toEqual([
      '2027-01',
      '2027-02',
      '2027-03',
    ]);
  });

  it('names the months the deposits do not match, short or over', () => {
    const got = unmatched(
      ['2026-04', '2026-05', '2026-06'],
      new Map([
        ['2026-04', 100n],
        ['2026-05', 100n],
      ]),
      new Map([
        ['2026-04', 100n],
        ['2026-05', 90n],
        ['2026-06', 5n],
      ]),
    );
    expect(got.map((m) => m.month)).toEqual(['2026-05', '2026-06']);
  });
});
