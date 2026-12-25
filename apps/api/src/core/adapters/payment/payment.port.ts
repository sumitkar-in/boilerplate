/** A payment provider that hosts a page where a customer pays one amount. No webhooks: the status is asked for. */
export const GATEWAY_PROVIDERS = ['razorpay', 'payu', 'fake'] as const;
export type GatewayProvider = (typeof GATEWAY_PROVIDERS)[number];

/** One tenant's account with a provider. Passed on every call, so nothing of one tenant is reused for another. */
export type GatewayAccount = {
  tenantId: string;
  isLive: boolean;
  keyId: string;
  secret: string;
  merchantId?: string;
};

export type LinkRequest = {
  /** Our own id for the link: letters and digits, at most 25. */
  reference: string;
  amountMinor: bigint;
  currency: string;
  description: string;
  expiresAt: Date;
  customer: { name: string; phone?: string; email?: string };
};

export type LinkStatus = {
  state: 'pending' | 'paid' | 'expired' | 'cancelled';
  paidMinor?: bigint;
  currency?: string;
  paymentId?: string;
};

export interface PaymentGatewayPort {
  create(
    account: GatewayAccount,
    request: LinkRequest,
  ): Promise<{ providerId: string; url: string }>;
  status(account: GatewayAccount, providerId: string): Promise<LinkStatus>;
}

/** Why a call failed, in words safe to show and log: never a key or a header. */
export class GatewayError extends Error {
  constructor(
    message: string,
    /** True when the provider may have acted anyway (timeout, server error). */
    readonly outcomeUnknown = false,
  ) {
    super(message);
  }
}

export const PAYMENT_GATEWAYS = Symbol('PAYMENT_GATEWAYS');
export type PaymentGateways = Partial<
  Record<GatewayProvider, PaymentGatewayPort>
>;
