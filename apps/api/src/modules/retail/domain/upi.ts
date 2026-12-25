import { minorToDecimal } from '@boilerplate/contracts';

export type UpiRequest = {
  vpa: string;
  payeeName: string;
  amountMinor: string;
  reference: string;
  note: string;
};

/** A UPI deep link (NPCI linking specification): the same text goes in the QR and opens a UPI app. INR only. */
export function upiUri(r: UpiRequest): string {
  // encodeURIComponent, not URLSearchParams: a "+" for a space is shown as "+" by UPI apps.
  const e = encodeURIComponent;
  return [
    `upi://pay?pa=${e(r.vpa).replace('%40', '@')}`,
    `pn=${e(r.payeeName)}`,
    `am=${minorToDecimal(r.amountMinor, 'INR')}`,
    'cu=INR',
    `tr=${e(r.reference)}`,
    `tn=${e(r.note)}`,
  ].join('&');
}
