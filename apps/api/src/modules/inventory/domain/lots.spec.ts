import {
  LotRuleError,
  assertLotDates,
  assertLotNumber,
  assertSingleUnit,
  assertTrackingRules,
  daysToExpiry,
  luhnValid,
  sanitizeLotAttributes,
  assertSecondImei,
} from './lots';

describe('lot rules', () => {
  it('checks the Luhn digit', () => {
    expect(luhnValid('490154203237518')).toBe(true);
    expect(luhnValid('490154203237519')).toBe(false);
    expect(luhnValid('49015420323751x')).toBe(false);
  });

  it('wants a valid 15-digit IMEI, and any text for a batch or serial', () => {
    expect(assertLotNumber('imei', ' 490154203237518 ')).toBe(
      '490154203237518',
    );
    expect(() => assertLotNumber('imei', '490154203237519')).toThrow(
      LotRuleError,
    );
    expect(() => assertLotNumber('imei', '4901542032375')).toThrow(
      LotRuleError,
    );
    expect(assertLotNumber('batch', 'B-2026-07')).toBe('B-2026-07');
    expect(() => assertLotNumber('serial', '  ')).toThrow(/Give the lot/);
  });

  it('allows expiry on batch items only', () => {
    expect(() => assertTrackingRules('batch', true)).not.toThrow();
    expect(() => assertTrackingRules('serial', true)).toThrow(/batch/);
    expect(() => assertTrackingRules('none', true)).toThrow(/batch/);
    expect(() => assertTrackingRules('none', false)).not.toThrow();
  });

  it('needs an expiry exactly when the item has one, and not before the make date', () => {
    expect(() => assertLotDates(true, null, null)).toThrow(/expiry date/);
    expect(() => assertLotDates(false, '2027-01-01', null)).toThrow(
      /does not keep/,
    );
    expect(() => assertLotDates(true, '2027-01-01', '2027-02-01')).toThrow(
      /before/,
    );
    expect(() =>
      assertLotDates(true, '2027-01-01', '2026-06-01'),
    ).not.toThrow();
  });

  it('keeps serial and IMEI moves to one unit of the unit scale', () => {
    expect(() => assertSingleUnit('serial', 1000n, 3)).not.toThrow();
    expect(() => assertSingleUnit('imei', -1000n, 3)).not.toThrow();
    expect(() => assertSingleUnit('serial', 2000n, 3)).toThrow(/one unit/);
    expect(() => assertSingleUnit('batch', 5000n, 3)).not.toThrow();
  });

  it('counts days to expiry, negative once expired', () => {
    expect(daysToExpiry('2026-12-13', '2026-12-20')).toBe(7);
    expect(daysToExpiry('2026-12-13', '2026-12-13')).toBe(0);
    expect(daysToExpiry('2026-12-13', '2026-12-10')).toBe(-3);
  });

  it('drops undefined and inactive keys and checks kinds', () => {
    const defs = [
      { code: 'colour', kind: 'text' as const, isActive: true },
      { code: 'warranty', kind: 'number' as const, isActive: true },
      { code: 'made', kind: 'date' as const, isActive: true },
      { code: 'old', kind: 'text' as const, isActive: false },
    ];
    expect(
      sanitizeLotAttributes(defs, {
        colour: 'red',
        warranty: '12',
        made: '2026-01-02',
        old: 'x',
        evil: 'y',
        empty: '',
      }),
    ).toEqual({ colour: 'red', warranty: 12, made: '2026-01-02' });
    expect(() => sanitizeLotAttributes(defs, { warranty: 'abc' })).toThrow(
      /number/,
    );
    expect(() => sanitizeLotAttributes(defs, { made: '2026/01/02' })).toThrow(
      /date/,
    );
  });
});

describe('IMEI numbers', () => {
  const [one, two] = ['490154203237518', '356938035643809'];
  it('reads a number written in groups', () => {
    expect(assertLotNumber('imei', '49-015420-323751 8')).toBe(one);
  });
  it('takes a second IMEI for IMEI items only, and not the first again', () => {
    expect(assertSecondImei('imei', one, two)).toBe(two);
    expect(assertSecondImei('imei', one, ' ')).toBeUndefined();
    expect(() => assertSecondImei('imei', one, one)).toThrow(LotRuleError);
    expect(() => assertSecondImei('serial', 'A1', two)).toThrow(LotRuleError);
  });
});
