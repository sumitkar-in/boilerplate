import { gstinCheckDigit, gstinProblem } from './gstin';

describe('gstin', () => {
  it('works out the check digit', () => {
    expect(gstinCheckDigit('27AAPFU0939F1Z')).toBe('V');
  });
  it('accepts a right number and refuses a wrong one', () => {
    expect(gstinProblem('27AAPFU0939F1ZV')).toBeNull();
    expect(gstinProblem('27AAPFU0939F1ZA')).toMatch('check digit');
  });
  it('does not judge other ids', () => {
    expect(gstinProblem('VAT-123')).toBeNull();
    expect(gstinProblem(null)).toBeNull();
  });
});
