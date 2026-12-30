import {
  assertCloseable,
  closingJournals,
  closingLines,
  fiscalYearOf,
  nextYearEnd,
  YearEndError,
} from './year-end';
import { MAX_LINES, validateVoucher } from './voucher';

describe('fiscal year', () => {
  it('follows the calendar when the year starts in January', () => {
    expect(fiscalYearOf('2026-06-15', 1)).toEqual({
      start: '2026-01-01',
      end: '2026-12-31',
    });
  });

  it('runs across the calendar year for another start month', () => {
    expect(fiscalYearOf('2026-02-10', 4)).toEqual({
      start: '2025-04-01',
      end: '2026-03-31',
    });
    expect(fiscalYearOf('2026-04-01', 4).start).toBe('2026-04-01');
    expect(fiscalYearOf('2026-03-31', 4).end).toBe('2026-03-31');
  });

  it('knows the end of a leap February year', () => {
    expect(fiscalYearOf('2024-01-10', 3).end).toBe('2024-02-29');
    expect(nextYearEnd('2024-02-29', 3)).toBe('2025-02-28');
  });

  it('refuses a bad month or date', () => {
    expect(() => fiscalYearOf('2026-01-01', 0)).toThrow(YearEndError);
    expect(() => fiscalYearOf('2026-02-30', 1)).toThrow(YearEndError);
  });
});

describe('closing a year', () => {
  const base = { startMonth: 4, today: '2026-12-13', lastClosedEnd: null };

  it('needs the last day of an ended year', () => {
    expect(assertCloseable({ ...base, yearEnd: '2026-03-31' }).start).toBe(
      '2025-04-01',
    );
    expect(() => assertCloseable({ ...base, yearEnd: '2026-03-30' })).toThrow(
      /last day/,
    );
    expect(() => assertCloseable({ ...base, yearEnd: '2027-03-31' })).toThrow(
      /not ended/,
    );
  });

  it('never skips a year', () => {
    expect(() =>
      assertCloseable({
        ...base,
        yearEnd: '2026-03-31',
        lastClosedEnd: '2024-03-31',
      }),
    ).toThrow(/2025-03-31 first/);
    expect(() =>
      assertCloseable({
        ...base,
        yearEnd: '2026-03-31',
        firstActivity: '2024-08-01',
      }),
    ).toThrow(/2025-03-31 first/);
    expect(
      assertCloseable({
        ...base,
        yearEnd: '2026-03-31',
        firstActivity: '2025-08-01',
      }).end,
    ).toBe('2026-03-31');
  });

  it('closes in order, never a year already closed', () => {
    expect(() =>
      assertCloseable({
        ...base,
        yearEnd: '2025-03-31',
        lastClosedEnd: '2026-03-31',
      }),
    ).toThrow(/already closed/);
  });
});

describe('closing lines', () => {
  const re = 'retained';

  it('moves a profit into retained earnings and zeroes every ledger', () => {
    const lines = closingLines(
      [
        { ledgerId: 'sales', net: -1000n },
        { ledgerId: 'rent', net: 300n },
        { ledgerId: 'idle', net: 0n },
      ],
      re,
    );
    expect(lines).toEqual([
      { ledgerId: 'sales', side: 'debit', minor: 1000n },
      { ledgerId: 'rent', side: 'credit', minor: 300n },
      { ledgerId: re, side: 'credit', minor: 700n },
    ]);
  });

  it('debits retained earnings for a loss', () => {
    const lines = closingLines(
      [
        { ledgerId: 'sales', net: -100n },
        { ledgerId: 'rent', net: 400n },
      ],
      re,
    );
    expect(lines.at(-1)).toEqual({ ledgerId: re, side: 'debit', minor: 300n });
  });

  it('always balances, and is empty with nothing to close', () => {
    const rows = [
      { ledgerId: 'a', net: -7n },
      { ledgerId: 'b', net: 3n },
      { ledgerId: 'c', net: 11n },
    ];
    const lines = closingLines(rows, re);
    const sum = (side: string) =>
      lines.filter((l) => l.side === side).reduce((s, l) => s + l.minor, 0n);
    expect(sum('debit')).toBe(sum('credit'));
    expect(closingLines([{ ledgerId: 'a', net: 0n }], re)).toEqual([]);
  });

  it('closes a year whose income and expense cancel with no retained earnings line', () => {
    const lines = closingLines(
      [
        { ledgerId: 'a', net: -50n },
        { ledgerId: 'b', net: 50n },
      ],
      re,
    );
    expect(lines.some((l) => l.ledgerId === re)).toBe(false);
  });
});

describe('closing journals', () => {
  it('splits a branch with more ledgers than a voucher has lines', () => {
    const rows = Array.from({ length: 450 }, (_, i) => ({
      ledgerId: `l${i}`,
      net: BigInt(i + 1),
    }));
    const journals = closingJournals(rows, 're');
    expect(journals).toHaveLength(3);
    for (const lines of journals) {
      expect(lines.length).toBeLessThanOrEqual(MAX_LINES);
      expect(() => validateVoucher(lines)).not.toThrow();
    }
    const carried = journals
      .flat()
      .filter((l) => l.ledgerId === 're')
      .reduce((sum, l) => sum + l.minor, 0n);
    expect(carried).toBe((450n * 451n) / 2n);
  });

  it('is empty when nothing is to close', () => {
    expect(closingJournals([{ ledgerId: 'a', net: 0n }], 're')).toEqual([]);
  });
});
