import { money, type CurrencyCode } from '../../../core/money';
import {
  accrueInterest,
  addMonths,
  buildSchedule,
  dayCountFraction,
  penaltyFor,
  reamortise,
  validateTerms,
  type LoanTerms,
} from './loans';

const INR = 'INR' as CurrencyCode;
const terms = (over: Partial<LoanTerms> = {}): LoanTerms => ({
  method: 'emi',
  principalMinor: 1_000_000_00n,
  currency: INR,
  rateBp: 1200,
  termMonths: 12,
  startDate: '2026-01-31',
  ...over,
});
const sumP = (s: { principalMinor: bigint }[]) =>
  s.reduce((a, l) => a + l.principalMinor, 0n);

describe('loan schedule', () => {
  it('emi principal parts add up to the principal and the balance ends at nil', () => {
    const s = buildSchedule(terms(), 'HALF_UP');
    expect(s).toHaveLength(12);
    expect(sumP(s)).toBe(1_000_000_00n);
    expect(s[11].balanceMinor).toBe(0n);
  });
  it('emi instalments are level apart from the last', () => {
    const s = buildSchedule(terms(), 'HALF_UP');
    const pay = (i: number) => s[i].principalMinor + s[i].interestMinor;
    expect(pay(0)).toBe(pay(5));
    expect(pay(0)).toBe(88_848_79n);
  });
  it('zero rate splits the principal evenly', () => {
    const s = buildSchedule(terms({ rateBp: 0 }), 'HALF_UP');
    expect(s.every((l) => l.interestMinor === 0n)).toBe(true);
    expect(sumP(s)).toBe(1_000_000_00n);
  });
  it('flat charges interest on the original principal and shares the remainder', () => {
    const s = buildSchedule(
      terms({ method: 'flat', principalMinor: 1_000n, termMonths: 3 }),
      'HALF_UP',
    );
    expect(s.map((l) => l.principalMinor)).toEqual([334n, 333n, 333n]);
    expect(new Set(s.map((l) => l.interestMinor)).size).toBe(1);
  });
  it('interest only repays all principal in the last instalment', () => {
    const s = buildSchedule(terms({ method: 'interest_only' }), 'HALF_UP');
    expect(s[10].principalMinor).toBe(0n);
    expect(s[11].principalMinor).toBe(1_000_000_00n);
  });
  it('month ends clamp', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
  });
  it('rejects bad terms', () => {
    expect(() => validateTerms(terms({ principalMinor: 0n }))).toThrow();
    expect(() => validateTerms(terms({ termMonths: 0 }))).toThrow();
    expect(() => validateTerms(terms({ rateBp: -1 }))).toThrow();
  });
});

describe('accrual and penalty', () => {
  it('counts days by basis', () => {
    expect(dayCountFraction('2026-01-01', '2026-02-01', '30_360').num).toBe(1n);
    expect(dayCountFraction('2026-01-01', '2026-02-01', 'act_365').den).toBe(
      365n,
    );
  });
  it('accrues one rounded amount', () => {
    expect(
      accrueInterest(
        1_000_000n,
        INR,
        1200,
        '2026-01-01',
        '2026-02-01',
        '30_360',
        'HALF_UP',
      ),
    ).toBe(10_000n);
  });
  it('charges no penalty when paid on time', () => {
    expect(
      penaltyFor(
        1000n,
        INR,
        2400,
        '2026-01-10',
        '2026-01-10',
        'act_365',
        'HALF_UP',
      ),
    ).toBe(0n);
    expect(
      penaltyFor(
        1_000_000n,
        INR,
        3650,
        '2026-01-01',
        '2026-01-11',
        'act_365',
        'HALF_UP',
      ),
    ).toBe(10_000n);
  });
});

describe('prepayment', () => {
  it('rebuilds the rest on the smaller balance and still clears', () => {
    const t = terms();
    const s = buildSchedule(t, 'HALF_UP');
    const out = reamortise(s, 3, 100_000_00n, t, 'HALF_UP');
    expect(out).toHaveLength(12);
    expect(out[11].balanceMinor).toBe(0n);
    expect(sumP(out.slice(3))).toBe(s[2].balanceMinor - 100_000_00n);
    expect(money(out[3].principalMinor, INR).minor).toBeGreaterThan(0n);
  });
  it('keeps the remaining principal equal to the balance across repeated prepayments', () => {
    const t = terms({
      method: 'flat',
      principalMinor: 30_000n,
      rateBp: 0,
      termMonths: 3,
    });
    const s = buildSchedule(t, 'HALF_UP');
    const once = reamortise(s, 1, 5_000n, t, 'HALF_UP');
    expect(sumP(once.slice(1))).toBe(15_000n);
    const twice = reamortise(once, 1, 5_000n, t, 'HALF_UP');
    expect(sumP(twice.slice(1))).toBe(10_000n);
    expect(twice.map((l) => l.principalMinor)).toEqual([
      10_000n,
      5_000n,
      5_000n,
    ]);
    expect(twice[2].balanceMinor).toBe(0n);
  });
  it('returns an empty schedule when the loan is paid off before the first instalment', () => {
    const t = terms({
      method: 'flat',
      principalMinor: 30_000n,
      rateBp: 0,
      termMonths: 3,
    });
    const s = buildSchedule(t, 'HALF_UP');
    expect(reamortise(s, 0, 30_000n, t, 'HALF_UP')).toEqual([]);
  });
  it('keeps the contractual due dates after a prepayment', () => {
    const t = terms({
      method: 'flat',
      principalMinor: 30_000n,
      rateBp: 0,
      termMonths: 3,
    });
    const s = buildSchedule(t, 'HALF_UP');
    expect(s.map((l) => l.dueDate)).toEqual([
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
    ]);
    const out = reamortise(s, 1, 5_000n, t, 'HALF_UP');
    expect(out.map((l) => l.dueDate)).toEqual([
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
    ]);
  });
  it('refuses more than the balance', () => {
    const t = terms();
    const s = buildSchedule(t, 'HALF_UP');
    expect(() => reamortise(s, 3, 999_999_999n, t, 'HALF_UP')).toThrow();
  });
});
