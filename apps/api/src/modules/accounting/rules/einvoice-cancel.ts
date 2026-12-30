import { RuleSet, type RuleFile } from '../../../core/rules-runtime';

export interface IrnCancelData {
  /** An IRN can be cancelled on the portal only for this long after it was issued. */
  windowHours: number;
  /** The same for an e-way bill. */
  ewayBillWindowHours: number;
}

const window: RuleFile<IrnCancelData> = {
  code: 'accounting.einvoice.cancel',
  version: 1,
  effectiveFrom: '2020-10-01',
  verified: false,
  source:
    'NIC e-invoice and e-way bill: cancellation within 24 hours; confirm with the provider before relying on it',
  data: { windowHours: 24, ewayBillWindowHours: 24 },
};

export const IRN_CANCEL_RULES = new RuleSet([window]);

const HOUR_MS = 60 * 60 * 1000;

/** Whether a number issued then can still be cancelled on the portal. */
export const cancellable = (issuedAt: Date, hours: number, now = Date.now()) =>
  now - issuedAt.getTime() <= hours * HOUR_MS;
