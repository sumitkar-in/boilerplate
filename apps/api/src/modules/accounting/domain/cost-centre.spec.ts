import { assertAllocations, withDescendants } from './cost-centre';
import { requestHash, reverseLines, type DraftLine } from './voucher';

const share = (costCentreId: string, minor: bigint) => ({
  costCentreId,
  minor,
});

describe('cost centre allocations', () => {
  it('accepts shares that add up exactly', () => {
    expect(() =>
      assertAllocations(1, 100n, [share('a', 60n), share('b', 40n)]),
    ).not.toThrow();
  });

  it.each([
    [[share('a', 99n)], /add up/],
    [[share('a', 101n)], /add up/],
    [[share('a', 50n), share('a', 50n)], /twice/],
    [[share('a', 100n), share('b', 0n)], /greater than zero/],
  ])('refuses %o', (shares, message) => {
    expect(() => assertAllocations(1, 100n, shares)).toThrow(message);
  });

  it('includes every level beneath a centre', () => {
    const tree = [
      { id: 'root', parentId: null },
      { id: 'leaf', parentId: 'mid' },
      { id: 'mid', parentId: 'root' },
      { id: 'other', parentId: null },
    ];
    expect(withDescendants('root', tree).sort()).toEqual([
      'leaf',
      'mid',
      'root',
    ]);
  });
});

describe('cost centres and the voucher fingerprint', () => {
  const lines: DraftLine[] = [
    { ledgerId: 'x', side: 'debit', minor: 100n },
    { ledgerId: 'y', side: 'credit', minor: 100n },
  ];
  const base = {
    voucherTypeId: 't',
    voucherDate: '2026-04-01',
    currency: 'INR',
    narration: '',
  };
  const withShares = (ids: string[]): DraftLine[] => [
    { ...lines[0], costCentres: ids.map((id) => share(id, 50n)) },
    lines[1],
  ];

  it('is unchanged for a voucher without allocations', () => {
    expect(requestHash({ ...base, lines: withShares([]) })).toBe(
      requestHash({ ...base, lines }),
    );
  });

  it('differs when the allocation differs, but not by its order', () => {
    const hash = (ids: string[]) =>
      requestHash({ ...base, lines: withShares(ids) });
    expect(hash(['a', 'b'])).toBe(hash(['b', 'a']));
    expect(hash(['a', 'b'])).not.toBe(hash(['a', 'c']));
  });

  it('keeps the allocation on the reversal', () => {
    expect(reverseLines(withShares(['a', 'b']))[0].costCentres).toHaveLength(2);
  });
});
