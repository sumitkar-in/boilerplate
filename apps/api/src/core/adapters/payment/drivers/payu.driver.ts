import { decimalToMinor } from '@boilerplate/contracts';
import { call } from '../http';
import {
  GatewayError,
  type GatewayAccount,
  type LinkStatus,
  type PaymentGatewayPort,
} from '../payment.port';

export type PayuUrls = {
  testApi: string;
  liveApi: string;
  testToken: string;
  liveToken: string;
};

/** PayU takes a ten-digit Indian number; anything else is left out. */
function tenDigits(phone?: string) {
  const digits = phone?.replace(/\D/g, '') ?? '';
  const local = digits.length === 12 ? digits.replace(/^91/, '') : digits;
  return local.length === 10 ? local : undefined;
}

const SCOPE = 'create_payment_links read_payment_links';

/**
 * PayU payment links (OAuth). Amounts are whole rupees. PayU does not document how a link shows as paid, so only a
 * readable collected amount above zero counts; anything else stays pending. Not tried against a real account.
 */
export function payuGateway(
  urls: PayuUrls,
  timeoutMs: number,
): PaymentGatewayPort {
  const tokens = new Map<string, { token: string; until: number }>();

  async function headers(a: GatewayAccount) {
    if (!a.merchantId) throw new GatewayError('PayU needs a merchant id');
    // Keyed by tenant as well as client: a token is never shared.
    const key = `${a.tenantId}:${a.isLive}:${a.keyId}`;
    let held = tokens.get(key);
    if (!held || held.until < Date.now()) {
      const body = await call(
        a.isLive ? urls.liveToken : urls.testToken,
        {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: a.keyId,
            client_secret: a.secret,
            grant_type: 'client_credentials',
            scope: SCOPE,
          }).toString(),
        },
        timeoutMs,
      );
      if (typeof body.access_token !== 'string')
        throw new GatewayError('PayU did not accept the keys');
      const seconds = Number(body.expires_in) || 0;
      held = {
        token: body.access_token,
        until: Date.now() + Math.max(seconds - 60, 0) * 1000,
      };
      tokens.set(key, held);
    }
    return {
      authorization: `Bearer ${held.token}`,
      merchantId: a.merchantId,
      'content-type': 'application/json',
    };
  }

  const api = (a: GatewayAccount) => (a.isLive ? urls.liveApi : urls.testApi);

  // PayU answers 200 even when it fails, with status -1.
  function result(body: Record<string, unknown>) {
    if (body.status !== 0 || typeof body.result !== 'object' || !body.result)
      throw new GatewayError('PayU refused the request');
    return body.result as Record<string, unknown>;
  }

  return {
    async create(account, r) {
      if (r.currency !== 'INR' || r.amountMinor % 100n !== 0n)
        throw new GatewayError('PayU links take whole rupees only');
      const made = result(
        await call(
          `${api(account)}/payment-links`,
          {
            method: 'POST',
            headers: await headers(account),
            body: JSON.stringify({
              subAmount: Number(r.amountMinor / 100n),
              currency: r.currency,
              invoiceNumber: r.reference,
              description: r.description,
              source: 'API',
              isPartialPaymentAllowed: false,
              expiryDate: r.expiresAt
                .toISOString()
                .slice(0, 19)
                .replace('T', ' '),
              customer: {
                ...r.customer,
                phone: tenDigits(r.customer.phone),
              },
            }),
          },
          timeoutMs,
        ),
      );
      if (typeof made.paymentLink !== 'string')
        throw new GatewayError('PayU did not return a link', true);
      return { providerId: r.reference, url: made.paymentLink };
    },

    async status(account, providerId): Promise<LinkStatus> {
      const link = result(
        await call(
          `${api(account)}/payment-links/${encodeURIComponent(providerId)}`,
          { headers: await headers(account) },
          timeoutMs,
        ),
      );
      const collected = link.totalAmountCollected;
      const paid =
        typeof collected === 'number' || typeof collected === 'string'
          ? decimalToMinor(String(collected), 'INR')
          : null;
      if (paid !== null && BigInt(paid) > 0n)
        return { state: 'paid', paidMinor: BigInt(paid), currency: 'INR' };
      // Inactive with nothing readable may be a paid link: only a readable zero says it lapsed.
      return {
        state: link.active === false && paid === '0' ? 'expired' : 'pending',
      };
    },
  };
}
