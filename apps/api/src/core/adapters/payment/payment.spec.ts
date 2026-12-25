import { payuGateway } from './drivers/payu.driver';
import { razorpayGateway } from './drivers/razorpay.driver';
import type { GatewayAccount, LinkRequest } from './payment.port';

const account: GatewayAccount = {
  tenantId: 'a',
  isLive: false,
  keyId: 'key',
  secret: 'shh',
  merchantId: 'm1',
};
const request: LinkRequest = {
  reference: 'PL1',
  amountMinor: 12345n,
  currency: 'INR',
  description: 'Bill 1',
  expiresAt: new Date('2030-01-01T00:00:00Z'),
  customer: { name: 'Asha' },
};
const urls = {
  testApi: 'https://api.test',
  liveApi: 'https://api.live',
  testToken: 'https://token.test',
  liveToken: 'https://token.live',
};

describe('payment gateway drivers', () => {
  let fetch: jest.SpyInstance;
  const answer = (body: object, status = 200) =>
    Promise.resolve(new Response(JSON.stringify(body), { status }));
  beforeEach(() => (fetch = jest.spyOn(globalThis, 'fetch')));
  afterEach(() => fetch.mockRestore());

  it('sends Razorpay paise and reads a paid link', async () => {
    fetch.mockReturnValueOnce(
      answer({ id: 'plink_1', short_url: 'https://rzp.io/i/x' }),
    );
    const gateway = razorpayGateway('https://rzp', 1000);
    await gateway.create(account, request);
    const sent = (fetch.mock.calls[0] as [string, RequestInit])[1];
    expect(JSON.parse(sent.body as string).amount).toBe(12345);
    fetch.mockReturnValueOnce(
      answer({ status: 'paid', amount_paid: 12345, currency: 'INR' }),
    );
    await expect(gateway.status(account, 'plink_1')).resolves.toMatchObject({
      state: 'paid',
      paidMinor: 12345n,
    });
  });

  it('refuses paise at PayU without calling it', async () => {
    await expect(
      payuGateway(urls, 1000).create(account, request),
    ).rejects.toThrow('whole rupees');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('keeps a PayU link pending unless a collected amount is readable', async () => {
    const gateway = payuGateway(urls, 1000);
    fetch
      .mockReturnValueOnce(answer({ access_token: 't', expires_in: 3600 }))
      .mockReturnValueOnce(
        answer({ status: 0, result: { status: 'paid', active: true } }),
      );
    await expect(gateway.status(account, 'PL1')).resolves.toEqual({
      state: 'pending',
    });
    fetch.mockReturnValueOnce(answer({ status: -1, message: 'no' }));
    await expect(gateway.status(account, 'PL1')).rejects.toThrow('refused');
  });

  it('does not call an inactive PayU link lapsed without a readable zero', async () => {
    const gateway = payuGateway(urls, 1000);
    fetch
      .mockReturnValueOnce(answer({ access_token: 't', expires_in: 3600 }))
      .mockReturnValueOnce(answer({ status: 0, result: { active: false } }))
      .mockReturnValueOnce(
        answer({
          status: 0,
          result: { active: false, totalAmountCollected: 0 },
        }),
      );
    await expect(gateway.status(account, 'PL1')).resolves.toEqual({
      state: 'pending',
    });
    await expect(gateway.status(account, 'PL1')).resolves.toEqual({
      state: 'expired',
    });
  });

  it("never reuses one tenant's PayU token for another", async () => {
    const gateway = payuGateway(urls, 1000);
    const link = { status: 0, result: { active: true } };
    fetch
      .mockReturnValueOnce(answer({ access_token: 'ta', expires_in: 3600 }))
      .mockReturnValueOnce(answer(link))
      .mockReturnValueOnce(answer({ access_token: 'tb', expires_in: 3600 }))
      .mockReturnValueOnce(answer(link));
    await gateway.status(account, 'PL1');
    await gateway.status({ ...account, tenantId: 'b' }, 'PL2');
    const last = (fetch.mock.calls[3] as [string, RequestInit])[1];
    expect((last.headers as Record<string, string>).authorization).toBe(
      'Bearer tb',
    );
  });

  it('marks a server error as outcome unknown', async () => {
    fetch.mockReturnValueOnce(answer({}, 502));
    await expect(
      razorpayGateway('https://rzp', 1000).create(account, request),
    ).rejects.toMatchObject({ outcomeUnknown: true });
  });
});
