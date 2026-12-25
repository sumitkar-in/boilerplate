/**
 * Planning defaults for identifier formats (India), installed once per tenant as dated rule data. They are
 * `verified: false` until an adviser signs them off; a tenant adds or replaces a format by inserting a newer row.
 */
export const PRESET_EFFECTIVE_FROM = '2000-01-01';

export interface FormatRule {
  /** Regular expression the normalised value must match. */
  pattern: string;
  /** Upper-case, digits only, or as typed. */
  normalise: 'upper' | 'digits' | 'none';
  /** How many trailing characters stay visible when masked. */
  visible: number;
}

export const FORMAT_PRESETS: Record<string, FormatRule> = {
  tax_id: {
    pattern: '^[A-Z]{5}[0-9]{4}[A-Z]$',
    normalise: 'upper',
    visible: 4,
  },
  national_id: { pattern: '^[0-9]{12}$', normalise: 'digits', visible: 4 },
  provident_fund: {
    pattern: '^[A-Z0-9/.-]{8,30}$',
    normalise: 'upper',
    visible: 4,
  },
  uan: { pattern: '^[0-9]{12}$', normalise: 'digits', visible: 4 },
  insurance: { pattern: '^[0-9]{10,17}$', normalise: 'digits', visible: 4 },
  bank_account: { pattern: '^[0-9]{6,20}$', normalise: 'digits', visible: 4 },
  bank_code: {
    pattern: '^[A-Z]{4}0[A-Z0-9]{6}$',
    normalise: 'upper',
    visible: 11,
  },
};

/** Statutory wage ceilings, in minor units of the tenant's base currency. Planning defaults only. */
export const THRESHOLD_PRESETS: Record<string, { minor: string }> = {
  insurance_wage_ceiling: { minor: '2100000' },
};
