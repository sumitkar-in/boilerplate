import {
  einvoiceJson,
  einvoiceProblems,
  type EinvoiceSource,
} from './einvoice';

const party = {
  gstin: '29ABCDE1234F1ZW',
  name: 'P',
  address: '1 Road',
  city: 'Pune',
  pin: '411001',
};
const source: EinvoiceSource = {
  documentNo: 'BILL-1',
  date: '2026-12-05',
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
      quantity: '2',
      rateBp: 1800,
      taxableMinor: 100_000n,
      igst: 0n,
      cgst: 9_000n,
      sgst: 9_000n,
      cess: 0n,
    },
  ],
};

describe('e-invoice', () => {
  it('builds INV-01 with rupee values and Indian dates', () => {
    expect(einvoiceProblems(source)).toEqual([]);
    const json = einvoiceJson(source);
    expect(json.DocDtls.Dt).toBe('05/12/2026');
    expect(json.ItemList[0].UnitPrice).toBe(500);
    expect(json.ValDtls.TotInvVal).toBe(1180);
  });
  it('names the invoice a credit note corrects', () => {
    expect(einvoiceJson(source)).not.toHaveProperty('RefDtls');
    const note = {
      ...source,
      kind: 'sales_return',
      original: { documentNo: 'SI/1', date: '2026-11-30' },
    };
    expect(einvoiceJson(note).RefDtls).toEqual({
      PrecDocDtls: [{ InvNo: 'SI/1', InvDt: '30/11/2026' }],
    });
  });
  it('refuses a number the portal would not take', () => {
    for (const documentNo of ['SALES/2026-27/00001', '0001', 'A B'])
      expect(einvoiceProblems({ ...source, documentNo })).toHaveLength(1);
    expect(
      einvoiceProblems({ ...source, documentNo: 'SI/2026-27/00001' }),
    ).toEqual([]);
  });
  it('names what is missing', () => {
    const bad = {
      ...source,
      buyer: { ...party, gstin: null, pin: null },
    };
    expect(einvoiceProblems(bad)).toHaveLength(2);
  });
});
