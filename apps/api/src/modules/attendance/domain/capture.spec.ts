import {
  addressAllowed,
  codeMatches,
  distanceMetres,
  isAddressRule,
  punchCode,
} from './capture';

describe('punch capture controls', () => {
  it('matches addresses and ranges', () => {
    const rules = ['10.0.0.0/24', '203.0.113.7', '2001:db8::/32'];
    expect(addressAllowed('10.0.0.9', rules)).toBe(true);
    expect(addressAllowed('::ffff:203.0.113.7', rules)).toBe(true);
    expect(addressAllowed('2001:db8::1', rules)).toBe(true);
    expect(addressAllowed('10.0.1.9', rules)).toBe(false);
    expect(addressAllowed('', rules)).toBe(false);
    expect(addressAllowed('anything', [])).toBe(true);
    expect(isAddressRule('10.0.0.0/33')).toBe(false);
    expect(isAddressRule('office')).toBe(false);
  });

  it('measures distance', () => {
    const office = { latitude: 22.5726, longitude: 88.3639 };
    expect(distanceMetres(office, office)).toBe(0);
    const north = { latitude: 22.5736, longitude: 88.3639 };
    expect(Math.round(distanceMetres(office, north))).toBe(111);
  });

  it('accepts the current and previous code only', () => {
    const at = 600_000;
    expect(codeMatches(punchCode('k', 10), 'k', at, 60)).toBe(true);
    expect(codeMatches(punchCode('k', 9).toLowerCase(), 'k', at, 60)).toBe(
      true,
    );
    expect(codeMatches(punchCode('k', 8), 'k', at, 60)).toBe(false);
    expect(codeMatches('', 'k', at, 60)).toBe(false);
  });
});
