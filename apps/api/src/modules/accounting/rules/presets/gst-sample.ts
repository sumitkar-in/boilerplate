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
  rateClass: 'standard' | 'reduced' | 'zero' | 'exempt' | 'special';
  rates: PresetRate[];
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
  creditRules: Record<PresetCode['rateClass'], 'recoverable' | 'blocked'>;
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
): PresetCode => ({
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

export const TAX_PRESETS = new RuleSet([GST_SAMPLE_PRESET]);
export const TAX_PRESET_KEY = GST_SAMPLE_PRESET.code;
