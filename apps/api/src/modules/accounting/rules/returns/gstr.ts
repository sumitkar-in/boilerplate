import { RuleSet, type RuleFile } from '../../../../core/rules-runtime';

export type TaxHead = 'igst' | 'cgst' | 'sgst' | 'cess';

export interface GstReturnData {
  /** An inter-state invoice to an unregistered buyer above this value is listed one by one ("B2C large"). */
  b2cLargeAboveMinor: string;
  /** Which return column each tax component code adds to. */
  heads: Record<string, TaxHead>;
  /** GSTR-3B boxes for credit given back and taken again; a reclaim also counts as credit available. */
  itcBoxes: { reversal: string; reclaim: string; available: string };
}

const heads: Record<string, TaxHead> = {
  integrated: 'igst',
  igst: 'igst',
  'part-a': 'cgst',
  cgst: 'cgst',
  'part-b': 'sgst',
  sgst: 'sgst',
  utgst: 'sgst',
  cess: 'cess',
};

const rules = (
  version: number,
  effectiveFrom: string,
  b2cLargeAboveMinor: string,
  effectiveTo?: string,
): RuleFile<GstReturnData> => ({
  ...(effectiveTo && { effectiveTo }),
  code: 'accounting.gst.returns',
  version,
  effectiveFrom,
  verified: false,
  source:
    'Secondary guides on GSTR-1 table 5; confirm against the CBIC notification before filing',
  data: {
    b2cLargeAboveMinor,
    heads,
    itcBoxes: {
      reversal: '4(B)(2)',
      reclaim: '4(D)(1)',
      available: '4(A)(5)',
    },
  },
});

export const GST_RETURN_RULES = new RuleSet([
  rules(1, '2017-07-01', '25000000', '2024-07-31'),
  rules(2, '2024-08-01', '10000000'),
]);
