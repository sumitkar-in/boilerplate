import {
  accrualLines,
  disbursalLines,
  repaymentLines,
  type PostingLine,
} from './postings';

const L = { principal: 'p', interest: 'i', accrued: 'a', settlement: 's' };
const bal = (lines: PostingLine[]) =>
  lines.reduce((n, x) => n + (x.side === 'debit' ? x.minor : -x.minor), 0n);

describe('loan posting lines', () => {
  it.each(['loan_taken', 'mortgage', 'loan_given', 'deposit_fixed'])(
    'balance for %s',
    (kind) => {
      expect(bal(disbursalLines(kind, L, 5000n))).toBe(0n);
      expect(bal(accrualLines(kind, L, 70n))).toBe(0n);
      expect(
        bal(
          repaymentLines(kind, L, {
            principal: 900n,
            interest: 100n,
            penalty: 5n,
            accruedBefore: 60n,
          }),
        ),
      ).toBe(0n);
    },
  );
  it('clears accrued first and sends the rest to interest', () => {
    const lines = repaymentLines('loan_taken', L, {
      principal: 0n,
      interest: 100n,
      penalty: 5n,
      accruedBefore: 60n,
    });
    expect(lines.find((x) => x.ledgerId === 'a')?.minor).toBe(60n);
    expect(lines.find((x) => x.ledgerId === 'i')?.minor).toBe(45n);
  });
  it('a loan taken credits the principal, a loan given debits it', () => {
    expect(disbursalLines('loan_taken', L, 10n)[1]).toMatchObject({
      ledgerId: 'p',
      side: 'credit',
    });
    expect(disbursalLines('loan_given', L, 10n)[1]).toMatchObject({
      ledgerId: 'p',
      side: 'debit',
    });
  });
});
