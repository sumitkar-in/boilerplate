import { createHash } from 'node:crypto';
import type { GspProvider } from '../gsp.port';

const digest = (value: object) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');

/** For development and tests only: the numbers it returns mean nothing to the government. */
export const fakeGsp: GspProvider = {
  enabled: true,
  generateIrn: (invoice) =>
    Promise.resolve({
      reference: digest(invoice),
      ackNo: `TEST-${digest(invoice).slice(0, 12)}`,
      signedQr: 'TEST ONLY',
    }),
  generateEwayBill: (bill) =>
    Promise.resolve({
      reference: `TEST-${digest(bill).slice(0, 12)}`,
      validUpto: '',
    }),
  cancelIrn: () => Promise.resolve(),
  cancelEwayBill: () => Promise.resolve(),
};
