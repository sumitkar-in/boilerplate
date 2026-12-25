import type { LinkStatus, PaymentGatewayPort } from '../payment.port';

/** For tests and local development: a link is paid when the test says so. Moves no money. */
export function fakeGateway() {
  const links = new Map<string, LinkStatus>();
  return {
    create: (_account, r) => {
      const providerId = `fake_${r.reference}`;
      links.set(providerId, { state: 'pending' });
      return Promise.resolve({
        providerId,
        url: `https://pay.invalid/${r.reference}`,
      });
    },
    status: (_account, providerId) =>
      Promise.resolve(links.get(providerId) ?? { state: 'pending' as const }),
    set: (providerId: string, status: LinkStatus) =>
      links.set(providerId, status),
  } satisfies PaymentGatewayPort & {
    set: (providerId: string, status: LinkStatus) => void;
  };
}
