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
  it('names what is missing', () => {
    const bad = {
      ...source,
      buyer: { ...party, gstin: null, pin: null },
    };
    expect(einvoiceProblems(bad)).toHaveLength(2);
  });
});
