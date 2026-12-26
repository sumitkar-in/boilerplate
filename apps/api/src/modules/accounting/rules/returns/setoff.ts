import { RuleSet, type RuleFile } from '../../../../core/rules-runtime';
import type { TaxHead } from './gstr';

export interface SetOffData {
  /** Credit heads in the order they are used up, each with the liabilities it may pay, in order. */
  order: Array<{ credit: TaxHead; pays: TaxHead[] }>;
}

const rule: RuleFile<SetOffData> = {
  code: 'accounting.gst.setoff',
  version: 1,
  effectiveFrom: '2017-07-01',
  verified: false,
  source:
    'CGST Act s.49(5), s.49A and Rule 88A as generally described; the official text could not be fetched. Confirm with an adviser.',
  data: {
    order: [
      { credit: 'igst', pays: ['igst', 'cgst', 'sgst'] },
      { credit: 'cgst', pays: ['cgst', 'igst'] },
      { credit: 'sgst', pays: ['sgst', 'igst'] },
      { credit: 'cess', pays: ['cess'] },
    ],
  },
};

export const GST_SETOFF_RULES = new RuleSet([rule]);
