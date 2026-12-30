export interface WithholdingPreset {
  code: string;
  name: string;
  kind: 'tds' | 'tcs';
  lawRef: string;
  rateBp: number;
  /** The rate when the other side gives no PAN (old 206AA and 206CC). */
  noPanRateBp: number;
  singleThresholdMinor?: string;
  annualThresholdMinor?: string;
  excessOnly?: boolean;
  effectiveFrom: string;
}

/** The month the financial year starts in. */
export const WITHHOLDING_YEAR_START_MONTH = 4;

/** Tax is deducted in whole rupees. */
export const WITHHOLDING_ROUND_TO_MINOR = '100';

/**
 * Planning defaults taken from secondary guides for tax year 2026-27 (Income-tax Act, 2025). NOT verified:
 * the rent limit is per month and is checked against each bill here; surcharge, cess and treaty rates for
 * non-residents are not worked out. A tax adviser confirms rates, thresholds, payee types and exemptions before they are relied on.
 */
export const WITHHOLDING_PRESETS: readonly WithholdingPreset[] = [
  {
    code: 'CONTRACT-IND',
    name: 'Contractor, individual or HUF',
    kind: 'tds',
    lawRef: 's.393 (old 194C)',
    rateBp: 100,
    noPanRateBp: 2000,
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
    noPanRateBp: 2000,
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
    noPanRateBp: 2000,
    annualThresholdMinor: '5000000',
    effectiveFrom: '2026-04-01',
  },
  {
    code: 'TECHNICAL',
    name: 'Technical services',
    kind: 'tds',
    lawRef: 's.393 (old 194J)',
    rateBp: 200,
    noPanRateBp: 2000,
    annualThresholdMinor: '5000000',
    effectiveFrom: '2026-04-01',
  },
  {
    code: 'PURCHASE-GOODS',
    name: 'Purchase of goods',
    kind: 'tds',
    lawRef: 's.393 (old 194Q)',
    rateBp: 10,
    noPanRateBp: 500,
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
    noPanRateBp: 500,
    effectiveFrom: '2026-04-01',
  },
  {
    code: 'MOTOR-VEHICLE',
    name: 'Motor vehicle above the limit',
    kind: 'tcs',
    lawRef: 's.394 (old 206C)',
    rateBp: 100,
    noPanRateBp: 500,
    singleThresholdMinor: '100000000',
    effectiveFrom: '2026-04-01',
  },
  {
    code: 'RENT-LAND',
    name: 'Rent of land, building or furniture',
    kind: 'tds',
    lawRef: 's.393 (old 194I)',
    rateBp: 1000,
    noPanRateBp: 2000,
    singleThresholdMinor: '5000000',
    effectiveFrom: '2026-04-01',
  },
  {
    code: 'RENT-PLANT',
    name: 'Rent of plant, machinery or equipment',
    kind: 'tds',
    lawRef: 's.393 (old 194I)',
    rateBp: 200,
    noPanRateBp: 2000,
    singleThresholdMinor: '5000000',
    effectiveFrom: '2026-04-01',
  },
  {
    code: 'COMMISSION',
    name: 'Commission or brokerage',
    kind: 'tds',
    lawRef: 's.393 (old 194H)',
    rateBp: 200,
    noPanRateBp: 2000,
    annualThresholdMinor: '2000000',
    effectiveFrom: '2026-04-01',
  },
  {
    code: 'INTEREST',
    name: 'Interest other than on securities',
    kind: 'tds',
    lawRef: 's.393 (old 194A)',
    rateBp: 1000,
    noPanRateBp: 2000,
    annualThresholdMinor: '1000000',
    effectiveFrom: '2026-04-01',
  },
  {
    code: 'DIVIDEND',
    name: 'Dividend',
    kind: 'tds',
    lawRef: 's.393 (old 194)',
    rateBp: 1000,
    noPanRateBp: 2000,
    annualThresholdMinor: '1000000',
    effectiveFrom: '2026-04-01',
  },
  {
    code: 'DIRECTOR',
    name: 'Fees to a director, other than salary',
    kind: 'tds',
    lawRef: 's.393 (old 194J)',
    rateBp: 1000,
    noPanRateBp: 2000,
    effectiveFrom: '2026-04-01',
  },
  {
    code: 'PARTNER',
    name: 'Salary, interest or commission to a partner',
    kind: 'tds',
    lawRef: 's.393 (old 194T)',
    rateBp: 1000,
    noPanRateBp: 2000,
    annualThresholdMinor: '2000000',
    effectiveFrom: '2026-04-01',
  },
  {
    code: 'BENEFIT',
    name: 'Business benefit or perquisite',
    kind: 'tds',
    lawRef: 's.393 (old 194R)',
    rateBp: 1000,
    noPanRateBp: 2000,
    annualThresholdMinor: '2000000',
    effectiveFrom: '2026-04-01',
  },
  {
    code: 'NON-RESIDENT',
    name: 'Royalty or technical fees to a non-resident',
    kind: 'tds',
    lawRef: 's.393 (old 195)',
    rateBp: 2000,
    noPanRateBp: 2000,
    effectiveFrom: '2026-04-01',
  },
];
