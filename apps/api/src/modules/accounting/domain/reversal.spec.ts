import { reversalDate, reversalRefusal } from './reversal';

describe('reversalRefusal', () => {
  const of = (sourceType: string | null, isClosing = false) =>
    reversalRefusal({ sourceType, isClosing });

  it('lets a person reverse what accounting itself posted', () => {
    for (const source of [
      null,
      'accounting.voucher-draft',
      'accounting.party-opening',
      'fx_settlement',
    ])
      expect(of(source)).toBeNull();
  });

  it('sends the closing journal back to the year end', () => {
    expect(of('year_close', true)).toMatch(/reopen the year/);
  });

  it("sends another module's voucher back to that module", () => {
    expect(of('assets.disposal')).toMatch(/posted by assets/);
    expect(of('retail_bill')).toMatch(/posted by retail/);
    expect(of('payroll.run')).toMatch(/posted by payroll/);
  });
});

describe('reversalDate', () => {
  it('is today, or the voucher date when that is later', () => {
    expect(reversalDate('2026-06-01', '2026-06-09')).toBe('2026-06-09');
    expect(reversalDate('2026-06-20', '2026-06-09')).toBe('2026-06-20');
  });
});
