import { taxBreakupBlocks } from './tax-breakup';

const line = (component: string, rateBp: number, supply: string) => ({
  itemNo: 1,
  component,
  label: component,
  rateBp,
  supply,
  baseMinor: '10000',
  amountMinor: String((10000 * rateBp) / 10000),
});

describe('taxBreakupBlocks', () => {
  it('prints nothing without tax lines', () => {
    expect(taxBreakupBlocks([], 'INR')).toEqual([]);
  });

  it('lists CGST and SGST for an intra-state supply', () => {
    const blocks = taxBreakupBlocks(
      [line('CGST', 250, 'within'), line('SGST', 250, 'within')],
      'INR',
    );
    expect(JSON.stringify(blocks)).toContain('CGST + SGST');
    expect(JSON.stringify(blocks)).toContain('CGST @ 2.50%');
  });

  it('lists a single IGST for an inter-state supply', () => {
    const blocks = taxBreakupBlocks([line('IGST', 500, 'between')], 'INR');
    expect(JSON.stringify(blocks)).toContain('IGST @ 5%');
    expect(JSON.stringify(blocks)).toContain('charged as IGST');
  });
});
