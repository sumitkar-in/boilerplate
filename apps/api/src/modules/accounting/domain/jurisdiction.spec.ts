import {
  IN_JURISDICTIONS,
  JURISDICTION_PACKS,
} from '../rules/presets/jurisdictions';
import { regionProblem, regionSearchText } from './jurisdiction';

const pack = IN_JURISDICTIONS.data;

describe('jurisdiction packs', () => {
  it('has unique codes, two digits each, in every pack', () => {
    for (const p of JURISDICTION_PACKS) {
      const codes = p.data.regions.map((r) => r.code);
      expect(new Set(codes).size).toBe(codes.length);
      expect(codes.every((c) => /^\d{2}$/.test(c))).toBe(true);
    }
  });
  it('is not marked verified: an adviser signs it off per tenant', () => {
    expect(IN_JURISDICTIONS.verified).toBe(false);
  });
  it('carries the West Bengal names the user asked for', () => {
    const wb = pack.regions.find((r) => r.code === '19')!;
    expect(wb).toMatchObject({ name: 'West Bengal', abbreviation: 'WB' });
    expect(wb.aliases).toEqual(['Paschimbanga', 'PBG']);
  });
  it('accepts a listed code, refuses another, and checks nothing without a pack', () => {
    expect(regionProblem(pack, '19')).toBeNull();
    expect(regionProblem(pack, '25')).toMatch(
      /not a state or union territory of India/,
    );
    expect(regionProblem(undefined, 'anything')).toBeNull();
  });
  it('finds a state by code, name, abbreviation or alias', () => {
    const wb = pack.regions.find((r) => r.code === '19')!;
    for (const q of ['19', 'west bengal', 'wb', 'paschimbanga', 'pbg'])
      expect(regionSearchText(wb)).toContain(q);
  });
});
