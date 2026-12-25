import type { CurrencyCode } from '../../../core/money';
import {
  RULE_PRESETS,
  type BonusRule,
  type EsiRule,
  type GratuityRule,
  type LwfRule,
  type PfRule,
  type Slab,
  type TdsRule,
} from '../rules/presets';
import { mergeChanges } from '../rules.service';
import {
  cappedWage,
  contributionPeriodStart,
  bonusAccrual,
  esi,
  gratuityAccrual,
  gratuityDue,
  lwf,
  pf,
  professionalTax,
} from './statutory';
import { annualTax, monthlyWithholding, slabTax } from './tds';

const INR = 'INR' as CurrencyCode;
const rule = <T>(key: string) =>
  RULE_PRESETS.find((r) => r.key === key && !r.effectiveFrom)!.value as T;
const pfRule = rule<PfRule>('pf');
const esiRule = rule<EsiRule>('esi');
const tds = rule<TdsRule>('tds');

describe('statutory', () => {
  it('pf caps the wage at the ceiling and says so', () => {
    const r = pf(2_000_000n, pfRule, 'employee', INR, 'HALF_UP');
    expect(r.amountMinor).toBe(180_000n);
    expect(r.warning).toBe('PF_WAGE_CEILING');
    expect(pf(1_000_000n, pfRule, 'employer', INR, 'HALF_UP').amountMinor).toBe(
      120_000n,
    );
    expect(
      pf(
        2_000_000n,
        { ...pfRule, contributeOnActual: true },
        'employee',
        INR,
        'HALF_UP',
      ).amountMinor,
    ).toBe(240_000n);
  });
  it('esi applies only at or below the gross ceiling', () => {
    expect(
      esi(2_000_000n, esiRule, 'employee', INR, 'HALF_UP').amountMinor,
    ).toBe(15_000n);
    expect(
      esi(2_000_000n, esiRule, 'employer', INR, 'HALF_UP').amountMinor,
    ).toBe(65_000n);
    const over = esi(2_100_001n, esiRule, 'employee', INR, 'HALF_UP');
    expect(over.amountMinor).toBe(0n);
    expect(over.warning).toBe('ESI_NOT_ELIGIBLE');
  });
  it('professional tax picks the West Bengal slab', () => {
    const slabs = rule<Slab[]>('pt.WB');
    expect(professionalTax(1_000_000n, slabs)).toBe(0n); // 10,000 exactly: nil
    expect(professionalTax(1_000_001n, slabs)).toBe(11_000n);
    expect(professionalTax(1_500_000n, slabs)).toBe(11_000n); // 15,000
    expect(professionalTax(1_500_001n, slabs)).toBe(13_000n);
    expect(professionalTax(2_500_000n, slabs)).toBe(13_000n);
    expect(professionalTax(4_000_000n, slabs)).toBe(15_000n); // 40,000
    expect(professionalTax(4_000_001n, slabs)).toBe(20_000n);
  });
  it('lwf is collected only in its months', () => {
    const r = rule<LwfRule>('lwf');
    expect(lwf(6, r, 'employee')).toBe(2000n);
    expect(lwf(5, r, 'employee')).toBe(0n);
  });
  it('bonus is capped at the calculation ceiling and needs eligibility', () => {
    const r = rule<BonusRule>('bonus');
    expect(
      bonusAccrual(1_000_000n, 1_500_000n, r, INR, 'HALF_UP').amountMinor,
    ).toBe(58_310n);
    expect(
      bonusAccrual(1_000_000n, 2_500_000n, r, INR, 'HALF_UP').amountMinor,
    ).toBe(0n);
  });
  it('gratuity needs the minimum service and respects the cap', () => {
    const r = rule<GratuityRule>('gratuity');
    expect(gratuityDue(5_000_000n, 4, r, INR, 'HALF_UP')).toBe(0n);
    expect(gratuityDue(5_200_000n, 5, r, INR, 'HALF_UP')).toBe(15_000_000n);
    expect(gratuityDue(5_000_000_000n, 30, r, INR, 'HALF_UP')).toBe(
      200_000_000n,
    );
    expect(gratuityAccrual(5_200_000n, r, INR, 'HALF_UP')).toBe(250_000n);
  });
});

describe('income tax withholding', () => {
  const regime = tds.regimes.new;
  it('slab tax charges each slab only for the income inside it', () => {
    expect(slabTax(80_000_000n, regime, INR, 'HALF_UP')).toBe(2_000_000n);
  });
  it('rebate clears the tax up to the rebate limit', () => {
    expect(annualTax(127_500_000n, regime, INR, 'HALF_UP')).toBe(0n);
  });
  it('adds cess above the rebate limit', () => {
    expect(annualTax(150_000_000n, regime, INR, 'HALF_UP')).toBe(9_750_000n);
  });
  it('spreads the yearly tax over the months left and never goes negative', () => {
    const base = {
      ytdTaxableMinor: 0n,
      currentTaxableMinor: 12_500_000n,
      monthsRemaining: 12,
      ytdWithheldMinor: 0n,
    };
    expect(monthlyWithholding(base, regime, INR, 'HALF_UP')).toBe(812_500n);
    expect(
      monthlyWithholding(
        { ...base, ytdWithheldMinor: 99_000_000n },
        regime,
        INR,
        'HALF_UP',
      ),
    ).toBe(0n);
    expect(
      monthlyWithholding(
        { ...base, monthsRemaining: 0 },
        regime,
        INR,
        'HALF_UP',
      ),
    ).toBe(0n);
  });
});

describe('ESI contribution periods', () => {
  it('finds the start of the period a month falls in', () => {
    expect(contributionPeriodStart('2026-09', [4, 10])).toBe('2026-04');
    expect(contributionPeriodStart('2026-10', [4, 10])).toBe('2026-10');
    expect(contributionPeriodStart('2027-02', [10, 4])).toBe('2026-10');
  });
});

describe('a ceiling that changes inside the month', () => {
  // September 2026: 16 days under 15,000, 14 under 25,000.
  const split = (wage: bigint, days = 16, of = 30) =>
    cappedWage(wage, '2500000', 'INR' as CurrencyCode, 'HALF_UP', {
      ceilingMinor: '1500000',
      days,
      of,
    });

  it('caps each part of the month on its own', () => {
    expect(split(1_400_000n)).toBe(1_400_000n);
    expect(split(2_000_000n)).toBe(1_733_333n);
    expect(split(3_000_000n)).toBe(1_966_667n);
    // Someone who left on the 14th never reaches the new ceiling.
    expect(split(2_000_000n, 14, 14)).toBe(1_500_000n);
  });
});

describe('old regime', () => {
  const held = RULE_PRESETS.find((r) => r.key === 'tds' && !r.effectiveFrom)!;
  const change = RULE_PRESETS.find((r) => r.key === 'tds' && r.effectiveFrom)!;
  const old = (
    mergeChanges(held.value, change.value, change.changes!) as TdsRule
  ).regimes.old;
  const tax = (rupees: number, age = 0) =>
    annualTax(
      BigInt(rupees) * 100n,
      old,
      'INR' as CurrencyCode,
      'HALF_UP',
      age,
    );

  it('gives no marginal relief past the rebate limit', () => {
    // 5,10,000 taxable after the 50,000 deduction: 14,500 and 4% cess.
    expect(tax(560_000)).toBe(1_508_000n);
    expect(tax(550_000)).toBe(0n);
  });

  it('exempts more for senior citizens', () => {
    expect(tax(1_050_000) - tax(1_050_000, 60)).toBe(260_000n);
    expect(tax(1_050_000) - tax(1_050_000, 80)).toBe(1_300_000n);
  });

  it('adds the 37 per cent surcharge above five crore', () => {
    expect(old.surcharge.at(-1)).toEqual({
      aboveMinor: '5000000000',
      rateBp: 3700,
    });
  });
});
