import { ineligibility } from './eligibility';

const limits = {
  maxPrincipalMinor: 1000n,
  maxPrincipalCurrency: 'INR',
  maxOpenPerEmployee: 1,
};
const loan = (principalMinor: bigint, open: number | null = 0) => ({
  principalMinor,
  currency: 'INR',
  open,
});

describe('loan eligibility', () => {
  it('holds a loan to the amount and the number open', () => {
    expect(ineligibility(limits, loan(1000n))).toBeNull();
    expect(ineligibility(limits, loan(1001n))).toMatch(/more than/);
    expect(ineligibility(limits, loan(1n, 1))).toMatch(/already/);
    expect(ineligibility(limits, loan(1n, null))).toBeNull();
    expect(ineligibility(limits, { ...loan(1n), currency: 'USD' })).toMatch(
      /currency/,
    );
  });
});
