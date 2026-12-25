import { GspError, type GspProvider } from '../gsp.port';

const unset = () =>
  Promise.reject(
    new GspError('No GST provider is set up: download the file and upload it'),
  );

export const noneGsp: GspProvider = {
  enabled: false,
  generateIrn: unset,
  generateEwayBill: unset,
  cancelIrn: unset,
  cancelEwayBill: unset,
};
