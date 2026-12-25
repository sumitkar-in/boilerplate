import { payslipParts } from './companies';

describe('payslipParts', () => {
  it('never puts two companies in one file', () => {
    const slips = [null, 'b', null, 'b', null].map((entityId) => ({
      entityId,
    }));
    expect(payslipParts(slips, 2).map((p) => p.map((s) => s.entityId))).toEqual(
      [['b', 'b'], [null, null], [null]],
    );
  });
});
