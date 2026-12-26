import { suggestMatches } from './bank-suggest';

const line = (id: string, amount: bigint, date = '2026-06-10') => ({
  id,
  amount,
  date,
});
const entry = (voucherId: string, amount: bigint, date = '2026-06-10') => ({
  voucherId,
  lineNo: 1,
  amount,
  date,
});

describe('bank match suggestions', () => {
  it('is sure only of a lone pair', () => {
    const [one] = suggestMatches([line('a', 5n)], [entry('v', 5n)], 3);
    expect(one.sure).toBe(true);
  });

  it('never chooses between equal amounts', () => {
    const twoEntries = suggestMatches(
      [line('a', 5n)],
      [entry('v', 5n), entry('w', 5n)],
      3,
    );
    expect(twoEntries[0]).toMatchObject({ sure: false });
    const twoLines = suggestMatches(
      [line('a', 5n), line('b', 5n)],
      [entry('v', 5n)],
      3,
    );
    expect(twoLines.map((s) => s.sure)).toEqual([false, false]);
  });

  it('keeps to the date window and the sign', () => {
    expect(
      suggestMatches([line('a', 5n)], [entry('v', 5n, '2026-06-14')], 3),
    ).toEqual([]);
    expect(suggestMatches([line('a', 5n)], [entry('v', -5n)], 3)).toEqual([]);
  });
});
