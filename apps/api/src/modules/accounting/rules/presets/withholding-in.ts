export interface WithholdingPreset {
  code: string;
  name: string;
  kind: 'tds' | 'tcs';
  lawRef: string;
  rateBp: number;
  singleThresholdMinor?: string;
  annualThresholdMinor?: string;
  excessOnly?: boolean;
  effectiveFrom: string;
}

/** The month the financial year starts in. */
export const WITHHOLDING_YEAR_START_MONTH = 4;

/**
 * Planning defaults taken from secondary guides for tax year 2026-27 (Income-tax Act, 2025). NOT verified:
 * a tax adviser confirms rates, thresholds, payee types and exemptions before they are relied on.
 */
export const WITHHOLDING_PRESETS: readonly WithholdingPreset[] = [
  {
    code: 'CONTRACT-IND',
    name: 'Contractor, individual or HUF',
    kind: 'tds',
    lawRef: 's.393 (old 194C)',
    rateBp: 100,
    singleThresholdMinor: '3000000',
    annualThresholdMinor: '10000000',
    effectiveFrom: '2026-04-01',
  },
  {
    code: 'CONTRACT-OTH',
    name: 'Contractor, others',
    kind: 'tds',
    lawRef: 's.393 (old 194C)',
    rateBp: 200,
    singleThresholdMinor: '3000000',
    annualThresholdMinor: '10000000',
    effectiveFrom: '2026-04-01',
  },
  {
    code: 'PROFESSIONAL',
    name: 'Professional fees',
    kind: 'tds',
    lawRef: 's.393 (old 194J)',
    rateBp: 1000,
    annualThresholdMinor: '5000000',
    effectiveFrom: '2026-04-01',
  },
  {
    code: 'TECHNICAL',
    name: 'Technical services',
    kind: 'tds',
    lawRef: 's.393 (old 194J)',
    rateBp: 200,
    annualThresholdMinor: '5000000',
    effectiveFrom: '2026-04-01',
  },
  {
    code: 'PURCHASE-GOODS',
    name: 'Purchase of goods',
    kind: 'tds',
    lawRef: 's.393 (old 194Q)',
    rateBp: 10,
    annualThresholdMinor: '500000000',
    excessOnly: true,
    effectiveFrom: '2026-04-01',
  },
  {
    code: 'SCRAP',
    name: 'Sale of scrap',
    kind: 'tcs',
    lawRef: 's.394 (old 206C)',
    rateBp: 200,
    effectiveFrom: '2026-04-01',
  },
  {
    code: 'MOTOR-VEHICLE',
    name: 'Motor vehicle above the limit',
    kind: 'tcs',
    lawRef: 's.394 (old 206C)',
    rateBp: 100,
    singleThresholdMinor: '100000000',
    effectiveFrom: '2026-04-01',
  },
];
