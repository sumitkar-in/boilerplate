/**
 * India planning defaults, installed once per tenant as dated rule data. Every row is `verified: false` until an
 * adviser signs it off; a tenant replaces a rule by inserting a newer row with a later effective date. Amounts are
 * minor units of the tenant's base currency (paise); rates are basis points.
 */
export const PACK = 'india';
export const PRESET_EFFECTIVE_FROM = '2000-01-01';

/**
 * How the employer's provident fund money splits into pension, and the charges paid on top. The pension share
 * comes out of the employer rate; insurance (EDLI) and administration are extra cost.
 */
export interface EpsRule {
  pensionBp: number;
  pensionCeilingMinor: string;
  edliBp: number;
  edliCeilingMinor: string;
  adminBp: number;
}

/** What can be claimed against tax, how much of it, and under which regime. */
export interface TaxReliefRule {
  regimes: Array<'new' | 'old'>;
  items: Array<{
    code: string;
    label: string;
    limitMinor?: string;
    /** Items sharing a limit. */
    group?: string;
  }>;
  groups: Record<string, { limitMinor: string }>;
  /** The group the employee's own provident fund counts towards. */
  ownFundGroup?: string;
  professionalTax: boolean;
  hra: {
    /** Components with this tag are the rent allowance. */
    tag: string;
    rentOverPayBp: number;
    cityBp: number;
    otherBp: number;
    cities: string[];
    /** Other spellings of those cities. */
    aliases?: Record<string, string>;
    /** A year's rent above this needs the landlord's tax number. */
    landlordPanAboveMinor: string;
  };
}

const reliefs = (section: Record<string, string>, cities: string[]) =>
  ({
    regimes: ['old'],
    items: [
      { code: 'SAVINGS', label: section.savings, group: 'savings' },
      { code: 'PENSION_EXTRA', label: section.pension, limitMinor: '5000000' },
      { code: 'HEALTH_SELF', label: section.health, limitMinor: '2500000' },
      {
        code: 'HEALTH_PARENTS',
        label: `${section.health}, parents`,
        limitMinor: '2500000',
      },
      {
        code: 'HEALTH_PARENTS_SENIOR',
        label: `${section.health}, senior parents`,
        limitMinor: '5000000',
      },
      { code: 'HOME_LOAN', label: section.homeLoan, limitMinor: '20000000' },
      { code: 'EDUCATION_LOAN', label: section.educationLoan },
    ],
    groups: { savings: { limitMinor: '15000000' } },
    ownFundGroup: 'savings',
    professionalTax: true,
    hra: {
      tag: 'hra',
      rentOverPayBp: 1000,
      cityBp: 5000,
      otherBp: 4000,
      cities,
      landlordPanAboveMinor: '10000000',
    },
  }) satisfies TaxReliefRule;

const METRO = ['MUMBAI', 'DELHI', 'KOLKATA', 'CHENNAI'];

/** The health limits as they are shared, and the other spellings of the cities. Released rows are not edited. */
const tightened = (rule: ReturnType<typeof reliefs>): TaxReliefRule => ({
  ...rule,
  items: rule.items.flatMap((item): TaxReliefRule['items'] => {
    if (item.code === 'HEALTH_SELF')
      return [
        { ...item, group: 'health_self' },
        {
          code: 'HEALTH_SELF_SENIOR',
          label: `${item.label}, self aged 60 or over`,
          limitMinor: '5000000',
          group: 'health_self',
        },
      ];
    return item.code.startsWith('HEALTH_PARENTS')
      ? [{ ...item, group: 'health_parents' }]
      : [item];
  }),
  groups: {
    ...rule.groups,
    health_self: { limitMinor: '5000000' },
    health_parents: { limitMinor: '5000000' },
  },
  hra: {
    ...rule.hra,
    aliases: {
      'NEW DELHI': 'DELHI',
      BOMBAY: 'MUMBAI',
      CALCUTTA: 'KOLKATA',
      MADRAS: 'CHENNAI',
      BANGALORE: 'BENGALURU',
    },
  },
});

const TIGHTENED_PATHS = ['items', 'groups', 'hra.aliases'];

const RELIEFS_1961 = reliefs(
  {
    savings: 'Section 80C',
    pension: 'Section 80CCD(1B)',
    health: 'Section 80D',
    homeLoan: 'Section 24(b) home loan interest',
    educationLoan: 'Section 80E',
  },
  METRO,
);
const RELIEFS_2025 = reliefs(
  {
    savings: 'Section 123 (was 80C)',
    pension: 'Section 124 (was 80CCD(1B))',
    health: 'Section 126 (was 80D)',
    homeLoan: 'Home loan interest',
    educationLoan: 'Section 129 (was 80E)',
  },
  [...METRO, 'BENGALURU', 'HYDERABAD', 'PUNE', 'AHMEDABAD'],
);

/** What the quarterly salary tax statement is called and when it is due. */
export interface TdsReturnRule {
  form: string;
  section: string;
  /** Month and day each quarter's statement is due, first quarter first. */
  dueDates: string[];
}

const RETURN_DUE = ['07-31', '10-31', '01-31', '05-31'];

/** Provident fund money is paid in whole units of the currency. */
export interface PfRoundingRule {
  unitMinor: string;
}

/** When ESI contribution periods begin. Cover lasts to the end of the period it was held in. */
export interface EsiPeriodRule {
  /** Calendar months, 1 to 12. */
  startMonths: number[];
}

/** How soon a leaver's wages are due. */
export interface SettlementDeadlineRule {
  /** Days after the last working day. */
  days: number;
}

/** How service is counted when someone leaves. */
export interface GratuityExitRule {
  /** A part-year longer than this counts as a year in the amount, not towards eligibility. */
  roundUpAfterMonths: number;
}

/** How long after the accounting year closes a bonus must be paid. */
export interface BonusPaymentRule {
  monthsAfterYearEnd: number;
}

/** When a month's deductions must reach the authority: a day of the following month. */
export interface ComplianceDuesRule {
  dues: {
    code: 'pf' | 'esi' | 'tds';
    day: number;
    /** MM-DD that replaces the day for March, where the law gives longer. */
    marchDue?: string;
  }[];
}

/** Ways employment ends for which gratuity needs no minimum service. */
export interface GratuityWaiverRule {
  reasons: string[];
}

export interface PfRule {
  employeeBp: number;
  employerBp: number;
  wageCeilingMinor: string;
  /** Pay on the actual wage above the ceiling when true. */
  contributeOnActual: boolean;
}
export interface EsiRule {
  /** Eligible when gross is at or below this. */
  grossCeilingMinor: string;
  employeeBp: number;
  employerBp: number;
}
export interface Slab {
  fromMinor: string;
  toMinor: string | null;
  /** Flat amount (professional tax) or rate in basis points (income tax). */
  amountMinor?: string;
  rateBp?: number;
}
export interface LwfRule {
  employeeMinor: string;
  employerMinor: string;
  /** Calendar months (1 to 12) in which it is collected. */
  months: number[];
}
/** A tenant's own rate on sales before tax; there is no statutory one, so none is preset. */
export interface CommissionRule {
  rateBp: number;
}
export interface BonusRule {
  eligibilityCeilingMinor: string;
  calcCeilingMinor: string;
  rateBp: number;
}
export interface GratuityRule {
  numerator: number;
  denominator: number;
  minYears: number;
  capMinor: string;
}
/**
 * Which statutory bases a computed earning enters. ESI has two: what contributions are worked on, and what decides
 * whether someone is covered at all.
 */
export interface StatutoryCounts {
  pf: boolean;
  esiContribution: boolean;
  esiEligibility: boolean;
  pt: boolean;
}
export const OVERTIME_COUNTS: StatutoryCounts = {
  pf: false,
  esiContribution: true,
  esiEligibility: false,
  pt: true,
};
export const SHIFT_ALLOWANCE_COUNTS: StatutoryCounts = {
  pf: false,
  esiContribution: true,
  esiEligibility: true,
  pt: true,
};

/** Overtime pay: the full-month wage over `divisorDays` x `hoursPerDay`, times the multiplier for the day. */
export interface OvertimeRule {
  divisorDays: number;
  hoursPerDay: number;
  workingBp: number;
  weeklyOffBp: number;
  holidayBp: number;
  counts?: StatutoryCounts;
}
/** Extra pay for each day worked on a shift, by shift id. There is no default: each company sets its own. */
export interface ShiftAllowanceRule {
  perDayMinor: Record<string, string>;
  counts?: StatutoryCounts;
}
/** Leave paid out: the full-month wage over `divisorDays`, for each day encashed. */
export interface EncashmentRule {
  divisorDays: number;
  /** Hours in a day, to value the leave of someone paid by the hour. */
  hoursPerDay?: number;
}
export interface TdsRegime {
  slabs: Slab[];
  standardDeductionMinor: string;
  rebateLimitMinor: string;
  rebateMaxMinor: string;
  cessBp: number;
  surcharge: Array<{ aboveMinor: string; rateBp: number }>;
  /** Tax just past the rebate limit is held to the income above it. */
  marginalRelief?: boolean;
  /** Higher exemptions by age in the tax year: nothing is payable up to `exemptMinor`. */
  ageExemptions?: Array<{ fromAge: number; exemptMinor: string }>;
}
export interface TdsRule {
  regimes: Record<'new' | 'old', TdsRegime>;
}

const LAKH = 10_000_000n; // 1,00,000 rupees in paise
const L = (n: bigint) => (n * LAKH).toString();

export const RULE_PRESETS: Array<{
  key: string;
  value: unknown;
  source: string;
  /** When the law changed. Left out for the values a tenant starts with. */
  effectiveFrom?: string;
  /** The only fields this change sets: the rest is kept as the tenant had it. */
  changes?: string[];
}> = [
  {
    key: 'pf',
    value: {
      employeeBp: 1200,
      employerBp: 1200,
      wageCeilingMinor: '1500000',
      contributeOnActual: false,
    } satisfies PfRule,
    source: 'planning default: provident fund',
  },
  {
    key: 'pf',
    effectiveFrom: '2026-09-17',
    changes: ['wageCeilingMinor'],
    value: {
      employeeBp: 1200,
      employerBp: 1200,
      wageCeilingMinor: '2500000',
      contributeOnActual: false,
    } satisfies PfRule,
    source:
      'wage ceiling 25,000: PIB releases on the notification of 2026-09-17',
  },
  {
    key: 'eps',
    effectiveFrom: '2026-09-17',
    changes: ['pensionCeilingMinor', 'edliCeilingMinor'],
    value: {
      pensionBp: 833,
      pensionCeilingMinor: '2500000',
      edliBp: 50,
      edliCeilingMinor: '2500000',
      adminBp: 50,
    } satisfies EpsRule,
    source: 'pension ceiling per PIB; insurance ceiling per secondary sources',
  },
  {
    key: 'eps',
    value: {
      pensionBp: 833,
      pensionCeilingMinor: '1500000',
      edliBp: 50,
      edliCeilingMinor: '1500000',
      adminBp: 50,
    } satisfies EpsRule,
    source: 'planning default: pension share and provident fund charges',
  },
  {
    key: 'esi',
    value: {
      grossCeilingMinor: '2100000',
      employeeBp: 75,
      employerBp: 325,
    } satisfies EsiRule,
    source: 'planning default: employee state insurance',
  },
  {
    // West Bengal professional tax on monthly gross. `from` is inclusive and `to` exclusive, so "up to 10,000" ends at
    // 10,000.01. Other states are added as `pt.<STATE>` rows by the tenant.
    key: 'pt.WB',
    value: [
      { fromMinor: '0', toMinor: '1000001', amountMinor: '0' },
      { fromMinor: '1000001', toMinor: '1500001', amountMinor: '11000' },
      { fromMinor: '1500001', toMinor: '2500001', amountMinor: '13000' },
      { fromMinor: '2500001', toMinor: '4000001', amountMinor: '15000' },
      { fromMinor: '4000001', toMinor: null, amountMinor: '20000' },
    ] satisfies Slab[],
    source:
      'planning default: West Bengal professional tax slabs (verify against the current state schedule)',
  },
  {
    key: 'lwf',
    value: {
      employeeMinor: '2000',
      employerMinor: '4000',
      months: [6, 12],
    } satisfies LwfRule,
    source: 'planning default: labour welfare fund (state specific)',
  },
  {
    key: 'bonus',
    value: {
      eligibilityCeilingMinor: '2100000',
      calcCeilingMinor: '700000',
      rateBp: 833,
    } satisfies BonusRule,
    source: 'planning default: statutory bonus',
  },
  {
    key: 'bonus_payment',
    value: { monthsAfterYearEnd: 8 } satisfies BonusPaymentRule,
    source: 'Payment of Bonus Act 1965 s.19: eight months from the year end',
  },
  {
    key: 'compliance_dues',
    value: {
      dues: [
        { code: 'pf', day: 15 },
        { code: 'esi', day: 15 },
        { code: 'tds', day: 7, marchDue: '04-30' },
      ],
    } satisfies ComplianceDuesRule,
    source: 'planning default: deposit dates for PF, ESI and tax deducted',
  },
  {
    key: 'gratuity',
    value: {
      numerator: 15,
      denominator: 26,
      minYears: 5,
      capMinor: '200000000',
    } satisfies GratuityRule,
    source: 'planning default: gratuity',
  },
  {
    key: 'gratuity_exit',
    value: { roundUpAfterMonths: 6 } satisfies GratuityExitRule,
    source: 'planning default: gratuity service',
  },
  {
    key: 'gratuity_waiver',
    value: { reasons: ['death', 'disablement'] } satisfies GratuityWaiverRule,
    source: 'Payment of Gratuity Act 1972 s.4(1): death or disablement',
  },
  {
    key: 'settlement_deadline',
    // The law counts working days; calendar days can only make the date earlier.
    value: { days: 2 } satisfies SettlementDeadlineRule,
    source: 'planning default: wages on exit',
  },
  {
    key: 'esi_period',
    value: { startMonths: [4, 10] } satisfies EsiPeriodRule,
    source: 'planning default: ESI contribution periods',
  },
  {
    key: 'tds',
    effectiveFrom: '2026-04-01',
    changes: [
      'regimes.new.marginalRelief',
      'regimes.old.marginalRelief',
      'regimes.old.surcharge',
      'regimes.old.ageExemptions',
    ],
    value: {
      regimes: {
        new: { marginalRelief: true },
        old: {
          marginalRelief: false,
          surcharge: [
            { aboveMinor: '500000000', rateBp: 1000 },
            { aboveMinor: '1000000000', rateBp: 1500 },
            { aboveMinor: '2000000000', rateBp: 2500 },
            { aboveMinor: '5000000000', rateBp: 3700 },
          ],
          ageExemptions: [
            { fromAge: 60, exemptMinor: '30000000' },
            { fromAge: 80, exemptMinor: '50000000' },
          ],
        },
      },
    },
    source: 'old regime rates: incometaxindia.gov.in and incometax.gov.in',
  },
  {
    key: 'tax_reliefs',
    value: RELIEFS_1961,
    source: 'planning default: Income-tax Act 1961 deductions',
  },
  {
    key: 'tax_reliefs',
    effectiveFrom: '2000-01-02',
    value: tightened(RELIEFS_1961),
    changes: TIGHTENED_PATHS,
    source: 'planning default: Income-tax Act 1961 deductions',
  },
  {
    key: 'tax_reliefs',
    effectiveFrom: '2026-04-01',
    value: RELIEFS_2025,
    source: 'Income-tax Act 2025 labels and city list from secondary sources',
  },
  {
    key: 'tax_reliefs',
    effectiveFrom: '2026-04-02',
    value: tightened(RELIEFS_2025),
    changes: TIGHTENED_PATHS,
    source: 'Income-tax Act 2025 labels and city list from secondary sources',
  },
  {
    key: 'tds_return',
    value: {
      form: '24Q',
      section: '192',
      dueDates: RETURN_DUE,
    } satisfies TdsReturnRule,
    source: 'planning default: Income-tax Act 1961',
  },
  {
    key: 'tds_return',
    effectiveFrom: '2026-04-01',
    value: {
      form: '138',
      section: '392',
      dueDates: RETURN_DUE,
    } satisfies TdsReturnRule,
    source: 'Income-tax Act 2025 form and section from secondary sources',
  },
  {
    key: 'pf_rounding',
    value: { unitMinor: '100' } satisfies PfRoundingRule,
    source: 'planning default: contributions to the nearest rupee',
  },
  {
    key: 'overtime',
    value: {
      divisorDays: 26,
      hoursPerDay: 8,
      workingBp: 20000,
      weeklyOffBp: 20000,
      holidayBp: 20000,
      counts: OVERTIME_COUNTS,
    } satisfies OvertimeRule,
    source: 'planning default: overtime at twice the ordinary rate',
  },
  {
    key: 'leave_encashment',
    value: { divisorDays: 30, hoursPerDay: 8 } satisfies EncashmentRule,
    source: 'planning default: a day of leave is a thirtieth of the wage',
  },
  {
    key: 'tds',
    value: {
      regimes: {
        new: {
          slabs: [
            { fromMinor: '0', toMinor: L(4n), rateBp: 0 },
            { fromMinor: L(4n), toMinor: L(8n), rateBp: 500 },
            { fromMinor: L(8n), toMinor: L(12n), rateBp: 1000 },
            { fromMinor: L(12n), toMinor: L(16n), rateBp: 1500 },
            { fromMinor: L(16n), toMinor: L(20n), rateBp: 2000 },
            { fromMinor: L(20n), toMinor: L(24n), rateBp: 2500 },
            { fromMinor: L(24n), toMinor: null, rateBp: 3000 },
          ],
          standardDeductionMinor: '7500000',
          rebateLimitMinor: L(12n),
          rebateMaxMinor: '6000000',
          cessBp: 400,
          surcharge: [
            { aboveMinor: L(50n), rateBp: 1000 },
            { aboveMinor: L(100n), rateBp: 1500 },
            { aboveMinor: L(200n), rateBp: 2500 },
          ],
        },
        old: {
          slabs: [
            { fromMinor: '0', toMinor: '25000000', rateBp: 0 },
            { fromMinor: '25000000', toMinor: L(5n), rateBp: 500 },
            { fromMinor: L(5n), toMinor: L(10n), rateBp: 2000 },
            { fromMinor: L(10n), toMinor: null, rateBp: 3000 },
          ],
          standardDeductionMinor: '5000000',
          rebateLimitMinor: L(5n),
          rebateMaxMinor: '1250000',
          cessBp: 400,
          surcharge: [
            { aboveMinor: L(50n), rateBp: 1000 },
            { aboveMinor: L(100n), rateBp: 1500 },
            { aboveMinor: L(200n), rateBp: 2500 },
          ],
        },
      },
    } satisfies TdsRule,
    source:
      'planning default: income tax, new and old regime (verify before use)',
  },
];

/** The rule key for professional tax in a state, for example `pt.WB`. */
export const ptKey = (state: string): string => `pt.${state.toUpperCase()}`;

/** Minimum wages have no preset: the tenant enters them from each state's notification. */
export const MIN_WAGE = 'min_wage.';
export const minWageKey = (state: string): string =>
  `${MIN_WAGE}${state.toUpperCase()}`;
