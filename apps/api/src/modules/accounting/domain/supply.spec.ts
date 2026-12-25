import { isUntaxed, supplyCategory } from './supply';

const lut = { number: 'AD1', validFrom: '2026-04-01', validTo: '2027-03-31' };
const none = { number: null, validFrom: null, validTo: null };

describe('supplyCategory', () => {
  it('leaves an ordinary supply domestic', () => {
    expect(supplyCategory('regular', true, '2026-05-01', lut)).toBe('domestic');
  });
  it('charges tax on SEZ and export sales unless a LUT covers the date', () => {
    expect(supplyCategory('sez', true, '2026-05-01', lut)).toBe(
      'sez_without_tax',
    );
    expect(supplyCategory('overseas', true, '2027-04-01', lut)).toBe(
      'export_with_tax',
    );
    expect(isUntaxed(supplyCategory('sez', true, '2026-05-01', none))).toBe(
      false,
    );
  });
  it('marks a purchase from abroad as an import', () => {
    expect(supplyCategory('overseas', false, '2026-05-01', lut)).toBe('import');
  });
});
