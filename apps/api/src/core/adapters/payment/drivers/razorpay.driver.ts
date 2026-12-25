import { call } from '../http';
import {
  GatewayError,
  type GatewayAccount,
  type LinkStatus,
  type PaymentGatewayPort,
} from '../payment.port';

const auth = (a: GatewayAccount) =>
  `Basic ${Buffer.from(`${a.keyId}:${a.secret}`).toString('base64')}`;

/** Razorpay payment links. Test and live share one address; the key decides. Amounts are in paise. */
export function razorpayGateway(
  baseUrl: string,
  timeoutMs: number,
): PaymentGatewayPort {
  return {
    async create(account, r) {
      if (r.amountMinor > BigInt(Number.MAX_SAFE_INTEGER))
        throw new GatewayError('The amount is too large');
      const phone = r.customer.phone?.replace(/[\s-]/g, '');
      const body = await call(
        `${baseUrl}/v1/payment_links`,
        {
          method: 'POST',
          headers: {
            authorization: auth(account),
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            amount: Number(r.amountMinor),
            currency: r.currency,
            accept_partial: false,
            reference_id: r.reference,
            description: r.description,
            expire_by: Math.floor(r.expiresAt.getTime() / 1000),
            customer: {
              name: r.customer.name,
              ...(phone && /^\+?\d{8,14}$/.test(phone)
                ? { contact: phone }
                : {}),
              ...(r.customer.email ? { email: r.customer.email } : {}),
            },
            notify: { sms: false, email: false },
          }),
        },
        timeoutMs,
      );
      if (typeof body.id !== 'string' || typeof body.short_url !== 'string')
        throw new GatewayError('The provider did not return a link', true);
      return { providerId: body.id, url: body.short_url };
    },

    async status(account, providerId): Promise<LinkStatus> {
      const body = await call(
        `${baseUrl}/v1/payment_links/${encodeURIComponent(providerId)}`,
        { headers: { authorization: auth(account) } },
        timeoutMs,
      );
      if (body.status === 'expired') return { state: 'expired' };
      if (body.status === 'cancelled') return { state: 'cancelled' };
      if (body.status !== 'paid' || !Number.isInteger(body.amount_paid))
        return { state: 'pending' };
      const payments = body.payments as
        Array<{ payment_id?: string }> | undefined;
      return {
        state: 'paid',
        paidMinor: BigInt(body.amount_paid as number),
        currency: String(body.currency),
        paymentId: payments?.[0]?.payment_id,
      };
    },
  };
}
