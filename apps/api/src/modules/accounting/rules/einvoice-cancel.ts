import { RuleSet, type RuleFile } from '../../../core/rules-runtime';

export interface IrnCancelData {
  /** An IRN can be cancelled on the portal only for this long after it was issued. */
  windowHours: number;
}

const window: RuleFile<IrnCancelData> = {
  code: 'accounting.einvoice.cancel',
  version: 1,
  effectiveFrom: '2020-10-01',
  verified: false,
  source:
    'NIC e-invoice API: cancellation within 24 hours; confirm with the provider before relying on it',
  data: { windowHours: 24 },
};

export const IRN_CANCEL_RULES = new RuleSet([window]);
