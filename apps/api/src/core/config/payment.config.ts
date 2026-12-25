import { registerAs } from '@nestjs/config';

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_LINK_DAYS = 7;

/** Payment providers. Addresses are set here by the operator, never by a tenant. */
export const paymentConfig = registerAs('payment', () => ({
  /** Keys that seal tenant provider secrets: `id:64-hex`, comma separated, first key writes. */
  secretKeys:
    process.env.PAYMENT_SECRET_KEYS ??
    (process.env.NODE_ENV === 'test' ? `test:${'cd'.repeat(32)}` : ''),
  timeoutMs: Number(process.env.PAYMENT_TIMEOUT_MS ?? DEFAULT_TIMEOUT_MS),
  linkDays: Number(process.env.PAYMENT_LINK_DAYS ?? DEFAULT_LINK_DAYS),
  /** The provider that moves no money, for tests and development. */
  fake:
    process.env.NODE_ENV !== 'production' &&
    (process.env.NODE_ENV === 'test' ||
      process.env.PAYMENT_GATEWAY_FAKE === 'true'),
  razorpayUrl: process.env.RAZORPAY_URL ?? 'https://api.razorpay.com',
  payu: {
    testApi: process.env.PAYU_TEST_API_URL ?? 'https://uatoneapi.payu.in',
    liveApi: process.env.PAYU_API_URL ?? 'https://oneapi.payu.in',
    testToken:
      process.env.PAYU_TEST_TOKEN_URL ??
      'https://uat-accounts.payu.in/oauth/token',
    liveToken:
      process.env.PAYU_TOKEN_URL ?? 'https://accounts.payu.in/oauth/token',
  },
}));
