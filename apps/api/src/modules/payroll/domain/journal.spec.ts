import { journalLines } from './journal';

describe('journalLines', () => {
  const e = (
    code: string,
    kind: 'earning' | 'deduction' | 'employer',
    amountMinor: bigint,
  ) => ({
    code,
    kind,
    amountMinor,
    expenseLedgerId: `exp-${code}`,
    payableLedgerId: `pay-${code}`,
  });
  it('balances: earnings and employer cost debit, deductions, employer dues and net credit', () => {
    const lines = journalLines(
      [
        e('BASIC', 'earning', 5_000_000n),
        e('PF_EE', 'deduction', 180_000n),
        e('PF_ER', 'employer', 180_000n),
      ],
      4_820_000n,
      'net',
    );
    const sum = (s: string) =>
      lines.filter((l) => l.side === s).reduce((t, l) => t + l.minor, 0n);
    expect(sum('debit')).toBe(5_180_000n);
    expect(sum('credit')).toBe(5_180_000n);
    expect(lines.find((l) => l.ledgerId === 'net')!.minor).toBe(4_820_000n);
  });
  it('merges components sharing a ledger', () => {
    const a = { ...e('A', 'earning', 100n), expenseLedgerId: 'x' };
    const b = { ...e('B', 'earning', 50n), expenseLedgerId: 'x' };
    expect(
      journalLines([a, b], 150n, 'net').filter((l) => l.ledgerId === 'x'),
    ).toEqual([{ ledgerId: 'x', side: 'debit', minor: 150n }]);
  });
  it('posts a correction that lowers pay by flipping the sides', () => {
    const lines = journalLines(
      [e('BASIC', 'earning', -100n), e('PF_EE', 'deduction', -12n)],
      -88n,
      'net',
    );
    expect(lines).toContainEqual({
      ledgerId: 'exp-BASIC',
      side: 'credit',
      minor: 100n,
    });
    expect(lines).toContainEqual({
      ledgerId: 'pay-PF_EE',
      side: 'debit',
      minor: 12n,
    });
    expect(lines).toContainEqual({
      ledgerId: 'net',
      side: 'debit',
      minor: 88n,
    });
  });
  it('refuses a missing ledger and an unbalanced journal', () => {
    expect(() =>
      journalLines(
        [{ ...e('A', 'earning', 1n), expenseLedgerId: null }],
        1n,
        'net',
      ),
    ).toThrow(/no expense ledger/);
    expect(() => journalLines([e('A', 'earning', 100n)], 90n, 'net')).toThrow(
      /does not balance/,
    );
  });
});
