import {
  PeriodLockError,
  PeriodLockedError,
  assertOpen,
  assertRealDate,
  overlapping,
  rangeHolding,
  validateLockChange,
  validateRange,
} from './period-lock';

const change = (over: Partial<Parameters<typeof validateLockChange>[0]>) => ({
  minReasonLength: 3,
  previous: null,
  next: '2026-06-30',
  today: '2026-12-12',
  reason: '',
  ...over,
});

describe('assertOpen', () => {
  it('allows everything when nothing is locked', () => {
    expect(() => assertOpen('2000-01-01', null)).not.toThrow();
  });

  it('refuses dates before and ON the lock date, allows the day after', () => {
    expect(() => assertOpen('2026-06-29', '2026-06-30')).toThrow(
      PeriodLockedError,
    );
    expect(() => assertOpen('2026-06-30', '2026-06-30')).toThrow(
      PeriodLockedError,
    );
    expect(() => assertOpen('2026-07-01', '2026-06-30')).not.toThrow();
  });

  it('compares across month and year ends correctly', () => {
    expect(() => assertOpen('2026-12-31', '2027-01-01')).toThrow(
      PeriodLockedError,
    );
    expect(() => assertOpen('2027-01-02', '2026-12-31')).not.toThrow();
  });

  it('says which date is locked', () => {
    expect(() => assertOpen('2026-01-01', '2026-03-31')).toThrow(/2026-03-31/);
  });
});

describe('assertRealDate', () => {
  it('accepts real dates including a leap day', () => {
    expect(() => assertRealDate('2028-02-29')).not.toThrow();
  });
  it('rejects impossible and malformed dates', () => {
    for (const bad of [
      '2027-02-29',
      '2026-13-01',
      '2026-00-10',
      '26-01-01',
      '',
      '2026-1-1',
    ]) {
      expect(() => assertRealDate(bad)).toThrow(PeriodLockError);
    }
  });
});

describe('validateLockChange', () => {
  it('locks forward without a reason', () => {
    expect(validateLockChange(change({}))).toBe('locked');
    expect(
      validateLockChange(
        change({ previous: '2026-03-31', next: '2026-06-30' }),
      ),
    ).toBe('locked');
  });

  it('allows locking through today but not tomorrow', () => {
    expect(validateLockChange(change({ next: '2026-12-12' }))).toBe('locked');
    expect(() => validateLockChange(change({ next: '2026-12-13' }))).toThrow(
      /future/,
    );
  });

  it('rejects an impossible date', () => {
    expect(() => validateLockChange(change({ next: '2026-02-30' }))).toThrow(
      PeriodLockError,
    );
  });

  it('rejects a no-op change', () => {
    expect(() =>
      validateLockChange(
        change({ previous: '2026-06-30', next: '2026-06-30' }),
      ),
    ).toThrow(/already/);
    expect(() =>
      validateLockChange(change({ previous: null, next: null })),
    ).toThrow(/already/);
  });

  it('needs a reason to reopen, whether moving back or removing the lock', () => {
    const back = { previous: '2026-06-30', next: '2026-03-31' };
    expect(() => validateLockChange(change(back))).toThrow(/reason/);
    expect(() => validateLockChange(change({ ...back, reason: '  ' }))).toThrow(
      /reason/,
    );
    expect(
      validateLockChange(change({ ...back, reason: 'late invoice' })),
    ).toBe('unlocked');
    expect(() =>
      validateLockChange(change({ previous: '2026-06-30', next: null })),
    ).toThrow(/reason/);
    expect(
      validateLockChange(
        change({ previous: '2026-06-30', next: null, reason: 'audit fix' }),
      ),
    ).toBe('unlocked');
  });
});

describe('period ranges', () => {
  const q2 = { fromDate: '2026-04-01', toDate: '2026-06-30' };
  const ok = { from: '2026-04-01', to: '2026-06-30', today: '2026-12-12' };

  it('accepts a real range ending today or earlier, a single day included', () => {
    expect(() => validateRange(ok)).not.toThrow();
    expect(() =>
      validateRange({ ...ok, from: '2026-12-12', to: '2026-12-12' }),
    ).not.toThrow();
  });

  it('rejects backwards, future-ending and non-calendar ranges', () => {
    expect(() =>
      validateRange({ ...ok, from: '2026-07-01', to: '2026-06-30' }),
    ).toThrow(PeriodLockError);
    expect(() => validateRange({ ...ok, to: '2026-12-13' })).toThrow(/future/);
    expect(() => validateRange({ ...ok, from: '2026-02-30' })).toThrow(
      /not a real date/,
    );
    expect(() => validateRange({ ...ok, to: 'June' })).toThrow(/YYYY-MM-DD/);
  });

  it('finds the range holding a date, inclusive at both ends', () => {
    expect(rangeHolding('2026-04-01', [q2])).toBe(q2);
    expect(rangeHolding('2026-06-30', [q2])).toBe(q2);
    expect(rangeHolding('2026-03-31', [q2])).toBeNull();
    expect(rangeHolding('2026-07-01', [q2])).toBeNull();
    expect(rangeHolding('2026-05-05', [])).toBeNull();
  });

  it('detects overlap, including touching days and containment, but not adjacent days', () => {
    expect(overlapping('2026-06-30', '2026-07-31', [q2])).toBe(q2);
    expect(overlapping('2026-01-01', '2026-04-01', [q2])).toBe(q2);
    expect(overlapping('2026-05-01', '2026-05-02', [q2])).toBe(q2);
    expect(overlapping('2026-01-01', '2026-12-31', [q2])).toBe(q2);
    expect(overlapping('2026-07-01', '2026-07-31', [q2])).toBeNull();
    expect(overlapping('2026-03-01', '2026-03-31', [q2])).toBeNull();
  });
});
