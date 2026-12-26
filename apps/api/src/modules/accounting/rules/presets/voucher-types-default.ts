import type { VoucherKind } from '@boilerplate/contracts';
import { RuleSet, type RuleFile } from '../../../../core/rules-runtime';

export interface VoucherTypesPresetData {
  types: Array<{ code: string; name: string; kind: VoucherKind }>;
  /** Every type gets one default series with these settings; the prefix is built from the type code. */
  series: {
    prefixTemplate: string;
    padding: number;
    resetPolicy: string;
    fiscalYearStartMonth: number;
  };
}

/**
 * Default voucher types, each with one default series resetting every fiscal year (April start).
 * Planning default: names and prefixes follow common practice, a tenant's accountant decides the final set.
 */
export const VOUCHER_TYPES_PRESET: RuleFile<VoucherTypesPresetData> = {
  code: 'accounting.voucher-types.default',
  // Version 2 adds the adjustment (AJ) and opening (OB) voucher types.
  version: 2,
  effectiveFrom: '2000-01-01',
  verified: false,
  source: 'common practice; a planning default, not advice',
  data: {
    types: [
      { code: 'JV', name: 'Journal Voucher', kind: 'journal' },
      { code: 'PV', name: 'Payment Voucher', kind: 'payment' },
      { code: 'RV', name: 'Receipt Voucher', kind: 'receipt' },
      { code: 'CV', name: 'Contra Voucher', kind: 'contra' },
      // Journals under their own number series, so year-end and opening entries can be told apart.
      { code: 'AJ', name: 'Adjustment Voucher', kind: 'journal' },
      { code: 'OB', name: 'Opening Voucher', kind: 'journal' },
      { code: 'SI', name: 'Sales Invoice', kind: 'sales' },
      { code: 'PI', name: 'Purchase Invoice', kind: 'purchase' },
      { code: 'CN', name: 'Credit Note', kind: 'credit_note' },
      { code: 'DN', name: 'Debit Note', kind: 'debit_note' },
    ],
    series: {
      prefixTemplate: '{code}/{PERIOD}/',
      padding: 5,
      resetPolicy: 'fiscal-year',
      fiscalYearStartMonth: 4,
    },
  },
};

export const VOUCHER_TYPES_PRESETS = new RuleSet([VOUCHER_TYPES_PRESET]);
