import type { CurrencyCode } from '../../../core/money';
import {
  RULE_PRESETS,
  type BonusRule,
  type EncashmentRule,
  type EsiRule,
  type GratuityRule,
  type LwfRule,
  type OvertimeRule,
  type PfRule,
  type Slab,
  type TdsRule,
} from '../rules/presets';
import {
  calculatePayslip,
  type ComponentDef,
  type EngineInput,
} from './engine';

const INR = 'INR' as CurrencyCode;
const r = <T>(k: string) =>
  RULE_PRESETS.find((x) => x.key === k && !x.effectiveFrom)!.value as T;
const rules = {
  pf: r<PfRule>('pf'),
  esi: r<EsiRule>('esi'),
  pt: r<Slab[]>('pt.WB'),
  lwf: r<LwfRule>('lwf'),
  bonus: r<BonusRule>('bonus'),
  gratuity: r<GratuityRule>('gratuity'),
  tds: r<TdsRule>('tds'),
  overtime: r<OvertimeRule>('overtime'),
  encashment: r<EncashmentRule>('leave_encashment'),
};
const c = (
  over: Partial<ComponentDef> & Pick<ComponentDef, 'code' | 'kind' | 'calc'>,
): ComponentDef => ({
  name: over.code,
  formula: null,
  statutory: null,
  tags: [],
  taxable: false,
  countsInGross: false,
  prorate: true,
  ...over,
});
const components: ComponentDef[] = [
  c({
    code: 'BASIC',
    kind: 'earning',
    calc: 'fixed',
    tags: ['basic'],
    taxable: true,
    countsInGross: true,
  }),
  c({
    code: 'HRA',
    kind: 'earning',
    calc: 'formula',
    formula: 'BASIC * 0.4',
    taxable: true,
    countsInGross: true,
  }),
  c({
    code: 'PF_EE',
    kind: 'deduction',
    calc: 'statutory',
    statutory: 'pf_employee',
  }),
  c({
    code: 'PF_ER',
    kind: 'employer',
    calc: 'statutory',
    statutory: 'pf_employer',
  }),
  c({ code: 'PT', kind: 'deduction', calc: 'statutory', statutory: 'pt' }),
];
const base = (over: Partial<EngineInput> = {}): EngineInput => ({
  currency: INR,
  mode: 'HALF_UP',
  components,
  fixedAmounts: new Map([['BASIC', 5_000_000n]]),
  month: '2026-04',
  daysInMonth: 30,
  activeDays: 30,
  unpaidDays: 0,
  rules,
  tds: {
    regime: 'new',
    ytdTaxableMinor: 0n,
    ytdWithheldMinor: 0n,
    monthsRemaining: 12,
  },
  ...over,
});
const line = (p: ReturnType<typeof calculatePayslip>, code: string) =>
  p.lines.find((l) => l.code === code)!.amountMinor;

describe('calculatePayslip', () => {
  it('computes a full month', () => {
    const p = calculatePayslip(base());
    expect(line(p, 'BASIC')).toBe(5_000_000n);
    expect(line(p, 'HRA')).toBe(2_000_000n);
    expect(p.grossMinor).toBe(7_000_000n);
    expect(line(p, 'PF_EE')).toBe(180_000n); // capped at the ceiling
    expect(line(p, 'PT')).toBe(20_000n);
    expect(p.deductionsMinor).toBe(200_000n);
    expect(p.netMinor).toBe(6_800_000n);
    expect(p.employerMinor).toBe(180_000n);
    expect(p.warnings.map((w) => w.code)).toContain('PF_WAGE_CEILING');
  });
  it('prorates for days outside a stint and for unpaid leave', () => {
    const half = calculatePayslip(base({ activeDays: 15 }));
    expect(line(half, 'BASIC')).toBe(2_500_000n);
    expect(half.payableDays).toBe(15);
    const leave = calculatePayslip(base({ unpaidDays: 3 }));
    expect(line(leave, 'BASIC')).toBe(4_500_000n);
    const none = calculatePayslip(base({ activeDays: 0 }));
    expect(none.grossMinor).toBe(0n);
    expect(line(none, 'PT')).toBe(0n);
  });
  it('refuses a statutory component with no rule in force', () => {
    expect(() => calculatePayslip(base({ rules: {} }))).toThrow(/No pf rule/);
  });
  it('flags a negative net', () => {
    const p = calculatePayslip(
      base({
        fixedAmounts: new Map([['BASIC', 0n]]),
        components: [
          ...components,
          c({ code: 'ADV', kind: 'deduction', calc: 'fixed', prorate: false }),
        ],
      }),
    );
    expect(p.netMinor).toBe(0n);
  });
  it('pays overtime at the full-month rate, even with unpaid days', () => {
    // 50,000.00 over 26 x 8 hours, twice over, for one hour: 480.77.
    const overtime = {
      workingMinutes: 60,
      weeklyOffMinutes: 0,
      holidayMinutes: 0,
    };
    const p = calculatePayslip(base({ unpaidDays: 15, overtime }));
    expect(line(p, 'BASIC')).toBe(2_500_000n);
    expect(line(p, 'OVERTIME')).toBe(48_077n);
    expect(p.grossMinor).toBe(3_548_077n);
  });
  it('pays a daily or hourly rate for what attendance counted', () => {
    const quantity = { paidDayUnits: 20500, regularMinutes: 9000 };
    const fixedAmounts = new Map([['BASIC', 80_000n]]);
    const daily = calculatePayslip(
      base({ payBasis: 'daily', quantity, fixedAmounts }),
    );
    expect(line(daily, 'BASIC')).toBe(1_640_000n);
    expect(daily.payableDays).toBe(20.5);
    const hourly = calculatePayslip(
      base({ payBasis: 'hourly', quantity, fixedAmounts }),
    );
    expect(line(hourly, 'BASIC')).toBe(12_000_000n);
    expect(() => calculatePayslip(base({ payBasis: 'daily' }))).toThrow(
      /attendance/,
    );
  });
  it('pays encashed leave at the full wage, outside the annual projection', () => {
    const p = calculatePayslip(base({ unpaidDays: 15, encashedUnits: 6000 }));
    // 50,000.00 / 30 x 6 days.
    expect(line(p, 'ENCASHMENT')).toBe(1_000_000n);
    expect(p.grossMinor).toBe(4_500_000n);
  });
  it('splits the employer provident fund into pension and fund, to the paisa', () => {
    const fund = [
      ...components,
      c({
        code: 'EPS',
        kind: 'employer',
        calc: 'statutory',
        statutory: 'eps_employer',
      }),
      c({
        code: 'EDLI',
        kind: 'employer',
        calc: 'statutory',
        statutory: 'edli_employer',
      }),
    ];
    const input = base({
      components: fund,
      fixedAmounts: new Map([['BASIC', 5_000_000n]]),
    });
    input.rules.eps = {
      pensionBp: 833,
      pensionCeilingMinor: '1500000',
      edliBp: 50,
      edliCeilingMinor: '1500000',
      adminBp: 50,
    };
    const slip = calculatePayslip(input);
    expect(line(slip, 'EPS')).toBe(124_950n);
    expect(line(slip, 'PF_ER') + line(slip, 'EPS')).toBe(
      line(
        calculatePayslip(base({ fixedAmounts: input.fixedAmounts })),
        'PF_ER',
      ),
    );
    expect(line(slip, 'EDLI')).toBe(7_500n);
    // Outside the pension scheme the employer's share stays whole in the fund.
    const outside = calculatePayslip({ ...input, pensionExempt: true });
    expect(line(outside, 'PF_ER')).toBe(line(slip, 'PF_ER') + 124_950n);
    expect(outside.lines.find((l) => l.code === 'EPS')?.amountMinor ?? 0n).toBe(
      0n,
    );
  });

  it('taxes one-off pay once, and the same whether it is paid now or was already', () => {
    const withTax = [
      ...components,
      c({
        code: 'TDS',
        kind: 'deduction',
        calc: 'statutory',
        statutory: 'tds',
      }),
    ];
    const high = (over: Partial<EngineInput> = {}) =>
      line(
        calculatePayslip(
          base({
            components: withTax,
            fixedAmounts: new Map([['BASIC', 15_000_000n]]),
            ...over,
          }),
        ),
        'TDS',
      );
    const arrear = {
      code: 'ARREAR',
      name: 'Back pay',
      kind: 'earning' as const,
      amountMinor: 3_000_000n,
      taxable: true,
    };
    const plain = high();
    const once = high({ adjustments: [arrear] });
    const everyMonth = high({
      fixedAmounts: new Map([['BASIC', 18_000_000n]]),
    });
    expect(once).toBeGreaterThan(plain);
    expect(once - plain).toBeLessThan(everyMonth - plain);
    // A correction run no longer carries the arrear as a line, but must still tax the month with it.
    const corrected = high({
      tds: {
        regime: 'new',
        ytdTaxableMinor: 0n,
        ytdWithheldMinor: 0n,
        monthsRemaining: 12,
        paidOneOffTaxableMinor: 3_000_000n,
      },
    });
    expect(corrected).toBe(once);
  });
  it('pays a shift allowance for each day on an allowed shift', () => {
    const p = calculatePayslip(
      base({
        rules: {
          ...rules,
          shiftAllowance: { perDayMinor: { night: '25000' } },
        },
        shiftDays: { night: 4, day: 20 },
      }),
    );
    expect(line(p, 'SHIFT_ALLOWANCE')).toBe(100_000n);
    expect(p.grossMinor).toBe(7_100_000n);
  });
  it('adds arrears and recoveries to net without moving statutory wages', () => {
    const p = calculatePayslip(
      base({
        adjustments: [
          {
            code: 'ARREAR',
            name: 'Arrear',
            kind: 'earning',
            amountMinor: 500_000n,
            taxable: true,
          },
          {
            code: 'RECOVERY',
            name: 'Advance',
            kind: 'deduction',
            amountMinor: 100_000n,
            taxable: false,
          },
        ],
      }),
    );
    expect(line(p, 'PF_EE')).toBe(180_000n);
    expect(p.grossMinor).toBe(7_500_000n);
    expect(p.deductionsMinor).toBe(300_000n);
    expect(p.netMinor).toBe(7_200_000n);
    expect(p.taxableMinor).toBe(7_500_000n);
  });
  it('pays a reimbursement in net pay without taxing it or moving statutory wages', () => {
    const without = calculatePayslip(base({}));
    const p = calculatePayslip(
      base({
        adjustments: [
          {
            code: 'REIMBURSEMENT',
            name: 'Travel',
            kind: 'earning',
            amountMinor: 250_000n,
            taxable: false,
          },
        ],
      }),
    );
    expect(line(p, 'PF_EE')).toBe(line(without, 'PF_EE'));
    expect(p.netMinor).toBe(without.netMinor + 250_000n);
    expect(p.taxableMinor).toBe(without.taxableMinor);
  });
  it('computes income tax last from taxable pay', () => {
    const withTds = [
      ...components,
      c({
        code: 'TDS',
        kind: 'deduction',
        calc: 'statutory',
        statutory: 'tds',
      }),
    ];
    const p = calculatePayslip(
      base({
        components: withTds,
        fixedAmounts: new Map([['BASIC', 8_928_572n]]),
      }),
    );
    expect(line(p, 'TDS')).toBeGreaterThan(0n);
    expect(p.netMinor).toBe(p.grossMinor - p.deductionsMinor);
  });
});
