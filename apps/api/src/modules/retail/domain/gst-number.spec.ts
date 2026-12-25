import { gstNumberProblem, supplyEndorsement } from './gst-number';

describe('GST document rules', () => {
  it('limits the number to 16 allowed characters', () => {
    expect(gstNumberProblem('BILL-000001')).toBeNull();
    expect(gstNumberProblem('INVOICE-2026/000001')).toMatch('16');
    expect(gstNumberProblem('A_1')).toMatch('valid');
  });
  it('words the zero-rated endorsement', () => {
    expect(supplyEndorsement('domestic')).toBeNull();
    expect(supplyEndorsement('export_without_tax')).toMatch('without payment');
    expect(supplyEndorsement('sez_with_tax')).toMatch('SEZ');
  });
});
