import type { PdfBlock } from '../../../core/pdf';
import { taxInvoicePdf, type TaxInvoicePrint } from './tax-invoice.print';

const party = {
  gstin: '29ABCDE1234F1ZW',
  name: 'Acme',
  address: '1 Road',
  city: 'Pune',
  pin: '411001',
};
const invoice: TaxInvoicePrint = {
  documentNo: 'SI/2026-27/00001',
  date: '2026-06-01',
  kind: 'sales',
  category: 'domestic',
  reverseCharge: false,
  placeOfSupply: '29',
  currency: 'INR',
  seller: party,
  buyer: party,
  items: [
    {
      hsnCode: '8471',
      unitCode: 'NOS',
      quantity: '2.0000',
      rateBp: 1800,
      taxableMinor: 100_000n,
      igst: 0n,
      cgst: 9_000n,
      sgst: 9_000n,
      cess: 0n,
    },
  ],
  branchId: null,
  totalMinor: 118_050n,
  dueDate: '2026-07-01',
  narration: null,
  descriptions: ['Laptop'],
  isReversed: false,
};
const totals = (blocks: PdfBlock[]) =>
  blocks.flatMap((b) => (b.type === 'totals' ? b.rows : []));
const header = (blocks: PdfBlock[]) =>
  Object.fromEntries(
    blocks
      .flatMap((b) => (b.type === 'keyValues' ? b.rows : []))
      .map((r) => [r.label, r.value]),
  );

describe('tax invoice print', () => {
  it('shows both parties, the item and the tax by head', () => {
    const doc = taxInvoicePdf(invoice, 'en-IN');
    expect(doc.title).toBe('Tax invoice');
    expect(header(doc.blocks)).toMatchObject({
      'Invoice no.': 'SI/2026-27/00001',
      'Buyer GSTIN': party.gstin,
      'Place of supply': '29',
      'Reverse charge': 'No',
    });
    expect(totals(doc.blocks).map((r) => r.label)).toEqual([
      'Taxable value',
      'CGST',
      'SGST',
      'Other charges and rounding',
      'Total',
    ]);
    expect(totals(doc.blocks)[3].value).toEqual({
      money: { minor: '50', currency: 'INR' },
    });
  });

  it('is a bill of supply when no tax is charged, and says why an export has none', () => {
    const untaxed = {
      ...invoice,
      items: [{ ...invoice.items[0], cgst: 0n, sgst: 0n, rateBp: 0 }],
      totalMinor: 100_000n,
    };
    expect(taxInvoicePdf(untaxed, 'en-IN').title).toBe('Bill of supply');
    const abroad = taxInvoicePdf(
      { ...untaxed, category: 'export_without_tax' },
      'en-IN',
    );
    expect(abroad.title).toBe('Tax invoice');
    expect(JSON.stringify(abroad.blocks)).toContain('letter of undertaking');
  });

  it('names the invoice a credit note corrects', () => {
    const doc = taxInvoicePdf(
      {
        ...invoice,
        kind: 'sales_return',
        original: { documentNo: 'SI/1', date: '2026-05-01' },
      },
      'en-IN',
    );
    expect(doc.title).toBe('Credit note');
    expect(header(doc.blocks)['Against invoice']).toBe('SI/1');
  });
});
