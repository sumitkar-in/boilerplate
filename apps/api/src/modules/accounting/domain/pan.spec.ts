import { isPan, maskPan, panOfGstin, payeeType } from './pan';

describe('PAN', () => {
  it('reads the shape, type, mask and the PAN inside a GSTIN', () => {
    expect(isPan('ABCPE1234F')).toBe(true);
    expect(isPan('ABCDE1234F')).toBe(false);
    expect(payeeType('ABCCE1234F')).toBe('company');
    expect(maskPan('ABCPE1234F')).toBe('XXXXXX234F');
    expect(panOfGstin('29ABCPE1234F1Z5')).toBe('ABCPE1234F');
  });
});
