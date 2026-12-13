import {
  assertBankUsable,
  bankLedgerCode,
  bankOpeningLines,
  IFSC_PATTERN,
} from './bank-account';

const account = { name: 'HDFC', isActive: true, branchIds: ['pune'] };

describe('bank account rules', () => {
  it('allows only the listed branches, or any when none are listed', () => {
    expect(() => assertBankUsable(account, 'pune')).not.toThrow();
    expect(() => assertBankUsable(account, 'delhi')).toThrow(/may not use/);
    expect(() => assertBankUsable(account, undefined)).toThrow(/may not use/);
    expect(() =>
      assertBankUsable({ ...account, branchIds: [] }, undefined),
    ).not.toThrow();
  });

  it('refuses an inactive account', () => {
    expect(() =>
      assertBankUsable({ ...account, isActive: false }, 'pune'),
    ).toThrow(/inactive/);
  });

  it('puts an overdraft opening on the credit side', () => {
    expect(
      bankOpeningLines({
        bankLedgerId: 'bank',
        openingLedgerId: 'open',
        side: 'credit',
        minor: 5n,
      }).map((l) => l.side),
    ).toEqual(['credit', 'debit']);
  });

  it('builds the ledger code and checks the IFSC shape', () => {
    expect(bankLedgerCode('B-{code}', 'HDFC')).toBe('B-HDFC');
    expect(IFSC_PATTERN.test('HDFC0001234')).toBe(true);
    expect(IFSC_PATTERN.test('HDFC1001234')).toBe(false);
  });
});
