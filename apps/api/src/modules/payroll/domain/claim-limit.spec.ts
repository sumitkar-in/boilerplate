import { overLimit } from './claim-limit';

const limits = {
  maxClaimMinor: 1000n,
  monthlyLimitMinor: 1500n,
  limitCurrency: 'INR',
};
const claim = (amountMinor: bigint, usedMinor = 0n, currency = 'INR') => ({
  amountMinor,
  usedMinor,
  currency,
});

describe('overLimit', () => {
  it('allows up to each limit and no further', () => {
    expect(overLimit(limits, claim(1000n, 500n))).toBeNull();
    expect(overLimit(limits, claim(1001n))).toBe('CLAIM');
    expect(overLimit(limits, claim(1000n, 501n))).toBe('MONTH');
  });

  it('does not compare amounts of different currencies', () => {
    expect(overLimit(limits, claim(1n, 0n, 'USD'))).toBe('CURRENCY');
    const none = {
      maxClaimMinor: null,
      monthlyLimitMinor: null,
      limitCurrency: null,
    };
    expect(overLimit(none, claim(9n, 0n, 'USD'))).toBeNull();
  });
});
