import {
  closeYear,
  lapsedCarry,
  monthlyShare,
  monthsOfYear,
  prorate,
} from './accrual';

const april = { key: '2030-04', first: '2030-04-01', last: '2030-04-30' };
const stint = (joinedOn: string, leftOn: string | null = null) => ({
  joinedOn,
  leftOn,
});

describe('leave accrual', () => {
  it('splits a year into months from its start month', () => {
    const months = monthsOfYear(2030, 4);
    expect(months[0]).toEqual(april);
    expect(months[11]).toEqual({
      key: '2031-03',
      first: '2031-03-01',
      last: '2031-03-31',
    });
  });

  it('allocates twelve shares that add back exactly', () => {
    const shares = Array.from({ length: 12 }, (_, i) => monthlyShare(10000, i));
    expect(shares.reduce((a, b) => a + b, 0)).toBe(10000);
    expect(monthlyShare(15000, 0)).toBe(1250);
  });

  it('prorates a mid-month join and exit to the rounding unit', () => {
    expect(prorate(1250, [stint('2029-01-01')], april, 500)).toBe(1250);
    expect(prorate(1250, [stint('2030-04-16')], april, 500)).toBe(500);
    expect(prorate(1250, [stint('2029-01-01', '2030-04-24')], april, 500)).toBe(
      1000,
    );
    expect(prorate(1250, [stint('2030-05-01')], april, 500)).toBe(0);
  });

  it('carries forward up to the cap and lapses the rest', () => {
    expect(closeYear(9000, 5000)).toEqual({ carried: 5000, expired: 4000 });
    expect(closeYear(2000, 5000)).toEqual({ carried: 2000, expired: 0 });
    expect(closeYear(-500, 5000)).toEqual({ carried: 0, expired: 0 });
    expect(lapsedCarry(5000, 2000)).toBe(3000);
    expect(lapsedCarry(5000, 6000)).toBe(0);
  });
});
