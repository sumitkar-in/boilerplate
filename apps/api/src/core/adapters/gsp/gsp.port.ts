/** The government e-invoice and e-way bill systems, reached through a GST Suvidha Provider. */
export interface GspProvider {
  /** False when no provider is set up: documents are then downloaded and uploaded by hand. */
  readonly enabled: boolean;
  generateIrn(
    invoice: object,
  ): Promise<{ reference: string; ackNo: string; signedQr: string }>;
  generateEwayBill(
    bill: object,
  ): Promise<{ reference: string; validUpto: string }>;
  cancelIrn(cancel: {
    irn: string;
    reasonCode: string;
    remarks: string;
  }): Promise<void>;
  cancelEwayBill(cancel: {
    number: string;
    reasonCode: string;
    remarks: string;
  }): Promise<void>;
}

export const GSP_PROVIDER = Symbol('GSP_PROVIDER');

/** Why the provider refused, in words that can be shown to the user. */
export class GspError extends Error {}
