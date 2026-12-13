import { OpeningRuleError, assertOpeningDate, openingLines } from './opening';

const base = {
  partyLedgerId: 'party',
  openingLedgerId: 'open',
  minor: 5000n,
};

describe('openingLines', () => {
  it('debits the customer receivable with a bill, against the opening ledger', () => {
    expect(
      openingLines({
        ...base,
        side: 'receivable',
        balance: 'owed',
        dueDate: '2026-05-01',
      }),
    ).toEqual([
      {
        ledgerId: 'party',
        side: 'debit',
        minor: 5000n,
        bill: { dueDate: '2026-05-01' },
      },
      { ledgerId: 'open', side: 'credit', minor: 5000n },
    ]);
  });
  it('credits the vendor payable with the vendor invoice number as the bill', () => {
    expect(
      openingLines({
        ...base,
        side: 'payable',
        balance: 'owed',
        billNo: 'V-9',
      }),
    ).toEqual([
      {
        ledgerId: 'party',
        side: 'credit',
        minor: 5000n,
        bill: { billNo: 'V-9' },
      },
      { ledgerId: 'open', side: 'debit', minor: 5000n },
    ]);
  });
  it('reverses both sides for an advance and gives it no bill', () => {
    expect(
      openingLines({ ...base, side: 'receivable', balance: 'advance' }),
    ).toEqual([
      { ledgerId: 'party', side: 'credit', minor: 5000n },
      { ledgerId: 'open', side: 'debit', minor: 5000n },
    ]);
    expect(
      openingLines({ ...base, side: 'payable', balance: 'advance' }),
    ).toEqual([
      { ledgerId: 'party', side: 'debit', minor: 5000n },
      { ledgerId: 'open', side: 'credit', minor: 5000n },
    ]);
  });
  it('refuses a non-positive amount, a bill on an advance and a vendor balance without its bill number', () => {
    const call = (over: object) => () =>
      openingLines({ ...base, side: 'receivable', balance: 'owed', ...over });
    expect(call({ minor: 0n })).toThrow(OpeningRuleError);
    expect(call({ balance: 'advance', billNo: 'x' })).toThrow(OpeningRuleError);
    expect(call({ side: 'payable' })).toThrow(OpeningRuleError);
  });
});

describe('assertOpeningDate', () => {
  it('allows any date before trading starts and dates up to the first transaction', () => {
    expect(() => assertOpeningDate('2026-04-01', null)).not.toThrow();
    expect(() => assertOpeningDate('2026-04-01', '2026-06-01')).not.toThrow();
    expect(() => assertOpeningDate('2026-06-01', '2026-06-01')).not.toThrow();
  });
  it('refuses a date after the first transaction', () => {
    expect(() => assertOpeningDate('2026-06-02', '2026-06-01')).toThrow(
      OpeningRuleError,
    );
  });
});
