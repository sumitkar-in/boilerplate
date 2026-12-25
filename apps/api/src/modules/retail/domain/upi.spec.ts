import { upiUri } from './upi';

describe('upiUri', () => {
  it('writes the amount exactly and encodes spaces as %20', () => {
    expect(
      upiUri({
        vpa: 'shop.one@okbank',
        payeeName: 'My Shop & Co',
        amountMinor: '10005',
        reference: 'UPI1A2B',
        note: 'Counter sale',
      }),
    ).toBe(
      'upi://pay?pa=shop.one@okbank&pn=My%20Shop%20%26%20Co&am=100.05&cu=INR&tr=UPI1A2B&tn=Counter%20sale',
    );
  });
});
