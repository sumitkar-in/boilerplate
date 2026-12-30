import type { RoundingMode } from '../../../../core/money';
import { RuleSet, type RuleFile } from '../../../../core/rules-runtime';

export type PresetRate = {
  component: string;
  label: string;
  scope: 'always' | 'within' | 'between';
  rateBp: number;
};
export type PresetCode = {
  code: string;
  name: string;
  kind: 'goods' | 'service';
  rateClass:
    'standard' | 'reduced' | 'zero' | 'exempt' | 'special' | 'out-of-scope';
  rates: PresetRate[];
  /** The first day the rate applies; the start of the tax when not given. */
  from?: string;
  /** The first day it no longer applies. */
  until?: string;
};
/** A system ledger for one component, created in the chart group with this template code. */
export type PresetLedger = {
  direction: 'output' | 'input';
  component: string;
  treatment: 'payable' | 'recoverable' | 'blocked';
  code: string;
  name: string;
  nature: 'liability' | 'asset' | 'expense';
  groupTemplateCode: string;
};
export interface TaxPresetData {
  /** How tax is rounded, once per line. A tenant can override it in its tax settings. */
  rounding: { mode: RoundingMode };
  /** Whether input tax on a rate class can be claimed. Copied to the tenant at install. */
  creditRules: Partial<
    Record<PresetCode['rateClass'], 'recoverable' | 'blocked'>
  >;
  ledgers: PresetLedger[];
  codes: PresetCode[];
}

const COMPONENTS = [
  { component: 'part-a', label: 'Central' },
  { component: 'part-b', label: 'State' },
  { component: 'integrated', label: 'Integrated' },
];

const ledgersFor = (c: {
  component: string;
  label: string;
}): PresetLedger[] => [
  {
    direction: 'output',
    component: c.component,
    treatment: 'payable',
    code: `TAXOUT-${c.component.toUpperCase()}`,
    name: `${c.label} payable`,
    nature: 'liability',
    groupTemplateCode: 'duties-taxes',
  },
  {
    direction: 'input',
    component: c.component,
    treatment: 'recoverable',
    code: `TAXIN-${c.component.toUpperCase()}`,
    name: `${c.label} input credit`,
    nature: 'asset',
    groupTemplateCode: 'tax-receivable',
  },
  {
    direction: 'input',
    component: c.component,
    treatment: 'blocked',
    code: `TAXBLK-${c.component.toUpperCase()}`,
    name: `${c.label} non-recoverable`,
    nature: 'expense',
    groupTemplateCode: 'operating-expenses',
  },
];

/** One slab: two equal parts inside a sub-jurisdiction, one integrated part between them. */
const slab = (
  pct: number,
  name: string,
  rateClass: PresetCode['rateClass'],
  dates: Pick<PresetCode, 'from' | 'until'> = {},
): PresetCode => ({
  ...dates,
  code: `TAX-${pct}`,
  name,
  kind: 'goods',
  rateClass,
  rates: [
    {
      component: 'part-a',
      label: 'Central',
      scope: 'within',
      rateBp: (pct * 100) / 2,
    },
    {
      component: 'part-b',
      label: 'State',
      scope: 'within',
      rateBp: (pct * 100) / 2,
    },
    {
      component: 'integrated',
      label: 'Integrated',
      scope: 'between',
      rateBp: pct * 100,
    },
  ],
});

/**
 * PLANNING DEFAULT, NOT VERIFIED. A sample multi-stage consumption tax (TAX.md archetype A1, split variant,
 * sample slabs 0, 5, 18 and 40 percent). Confirm every value with a qualified tax adviser before using it for
 * a real tenant. The preset is immutable: a tenant clones it into its own `ac_tax_*` rows and edits those.
 */
export const GST_SAMPLE_PRESET: RuleFile<TaxPresetData> = {
  code: 'tax.split-consumption.sample',
  version: 1,
  effectiveFrom: '2017-07-01',
  effectiveTo: '2025-09-21',
  verified: false,
  source: 'TAX.md sample parameters; not a statement of any current law',
  data: {
    rounding: { mode: 'HALF_UP' },
    creditRules: {
      standard: 'recoverable',
      reduced: 'recoverable',
      zero: 'recoverable',
      special: 'recoverable',
      exempt: 'blocked',
    },
    ledgers: COMPONENTS.flatMap(ledgersFor),
    codes: [
      slab(0, 'Zero rated', 'zero'),
      slab(5, 'Reduced rate', 'reduced'),
      slab(18, 'Standard rate', 'standard'),
      slab(40, 'Special rate', 'special'),
      {
        code: 'TAX-EXEMPT',
        name: 'Exempt',
        kind: 'goods',
        rateClass: 'exempt',
        rates: [],
      },
    ],
  },
};

/** The first day of the two-slab structure: 12% and 28% ended and 40% began. */
const TWO_SLABS = '2025-09-22';

/**
 * PLANNING DEFAULT, NOT VERIFIED. The same sample with each rate dated. A rate of 0.25% is not here: its halves
 * are finer than a basis point. Compensation cess is not here either: add its code and ledgers by hand.
 */
export const GST_SAMPLE_PRESET_V2: RuleFile<TaxPresetData> = {
  ...GST_SAMPLE_PRESET,
  version: 2,
  effectiveFrom: TWO_SLABS,
  effectiveTo: undefined,
  source:
    'Secondary guides on the rates from 22 September 2025; confirm against the CBIC rate notifications',
  data: {
    ...GST_SAMPLE_PRESET.data,
    creditRules: {
      ...GST_SAMPLE_PRESET.data.creditRules,
      'out-of-scope': 'blocked',
    },
    codes: [
      slab(0, 'Zero rated', 'zero'),
      slab(3, 'Gold, silver and jewellery', 'special'),
      slab(5, 'Reduced rate', 'reduced'),
      slab(12, 'Old reduced rate', 'reduced', { until: TWO_SLABS }),
      slab(18, 'Standard rate', 'standard'),
      slab(28, 'Old higher rate', 'special', { until: TWO_SLABS }),
      slab(40, 'Special rate', 'special', { from: TWO_SLABS }),
      {
        code: 'TAX-EXEMPT',
        name: 'Exempt',
        kind: 'goods',
        rateClass: 'exempt',
        rates: [],
      },
      {
        code: 'TAX-NONGST',
        name: 'Outside GST',
        kind: 'goods',
        rateClass: 'out-of-scope',
        rates: [],
      },
    ],
  },
};

export const TAX_PRESETS = new RuleSet([
  GST_SAMPLE_PRESET,
  GST_SAMPLE_PRESET_V2,
]);
export const TAX_PRESET_KEY = GST_SAMPLE_PRESET.code;
/** The day GST began: a rate with no date of its own is loaded from here. */
export const TAX_BEGAN = GST_SAMPLE_PRESET.effectiveFrom;
/** What a new tenant is given: the latest version, whose codes carry their own dates. */
export const currentTaxPreset = () =>
  TAX_PRESETS.versions<TaxPresetData>(TAX_PRESET_KEY).at(-1)!;
