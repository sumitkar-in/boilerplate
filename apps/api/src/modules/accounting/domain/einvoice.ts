import { currency, money, toMajorString } from '../../../core/money';

export interface PartyBlock {
  gstin: string | null;
  name: string;
  address: string | null;
  city: string | null;
  pin: string | null;
}

export interface EinvoiceSource {
  documentNo: string;
  date: string;
  kind: string;
  category: string;
  reverseCharge: boolean;
  placeOfSupply: string | null;
  currency: string;
  /** The invoice a note corrects. */
  original?: { documentNo: string; date: string };
  seller: PartyBlock;
  buyer: PartyBlock;
  items: Array<{
    hsnCode: string | null;
    unitCode: string | null;
    quantity: string | null;
    rateBp: number;
    taxableMinor: bigint;
    igst: bigint;
    cgst: bigint;
    sgst: bigint;
    cess: bigint;
  }>;
}

export interface Transport {
  transporterId?: string;
  vehicleNo?: string;
  distanceKm: number;
}

const SUPPLY: Record<string, string> = {
  domestic: 'B2B',
  sez_with_tax: 'SEZWP',
  sez_without_tax: 'SEZWOP',
  export_with_tax: 'EXPWP',
  export_without_tax: 'EXPWOP',
};

/** What the portal accepts as a document number: 16 letters, digits, dashes and slashes at most. */
const DOCUMENT_NO = /^[A-Za-z1-9][A-Za-z0-9/-]{0,15}$/;

const isExport = (s: EinvoiceSource) => s.category.startsWith('export');
const day = (iso: string) => iso.split('-').reverse().join('/');

/** What still has to be filled in before the government system would accept it; empty when ready. */
export function einvoiceProblems(s: EinvoiceSource): string[] {
  const out: string[] = [];
  if (!['sales', 'sales_return'].includes(s.kind))
    out.push('Only our own sales and credit notes are reported');
  if (!DOCUMENT_NO.test(s.documentNo))
    out.push(
      'The document number is not one the portal accepts: at most 16 letters, digits, - and /, not starting with 0',
    );
  if (!s.seller.gstin) out.push('Our GSTIN is missing');
  if (!s.buyer.gstin && !isExport(s))
    out.push('The buyer has no GSTIN (B2C is not reported)');
  for (const [who, p] of [
    ['Our', s.seller],
    ["The buyer's", s.buyer],
  ] as const) {
    if (!p.address || !p.city) out.push(`${who} address or city is missing`);
    if (!p.pin && !(who !== 'Our' && isExport(s)))
      out.push(`${who} PIN code is missing`);
  }
  if (s.items.some((i) => !i.hsnCode)) out.push('A line has no HSN/SAC code');
  return out;
}

const number = (code: string) => (minor: bigint) =>
  Number(toMajorString(money(minor, currency(code))));

const block = (p: PartyBlock, abroad = false) => ({
  Gstin: abroad ? 'URP' : p.gstin,
  LglNm: p.name,
  Addr1: p.address,
  Loc: p.city,
  Pin: abroad ? 999999 : Number(p.pin),
  Stcd: abroad ? '96' : p.gstin?.slice(0, 2),
});

/** The INV-01 document (schema 1.1), the fields a normal goods or services invoice needs. */
export function einvoiceJson(s: EinvoiceSource) {
  const n = number(s.currency);
  const total = (pick: (i: EinvoiceSource['items'][number]) => bigint) =>
    s.items.reduce((sum, i) => sum + pick(i), 0n);
  const value = (i: EinvoiceSource['items'][number]) =>
    i.taxableMinor + i.igst + i.cgst + i.sgst + i.cess;
  return {
    Version: '1.1',
    TranDtls: {
      TaxSch: 'GST',
      SupTyp: SUPPLY[s.category] ?? 'B2B',
      RegRev: s.reverseCharge ? 'Y' : 'N',
    },
    DocDtls: {
      Typ: s.kind === 'sales_return' ? 'CRN' : s.original ? 'DBN' : 'INV',
      No: s.documentNo,
      Dt: day(s.date),
    },
    SellerDtls: block(s.seller),
    BuyerDtls: {
      ...block(s.buyer, isExport(s)),
      Pos: isExport(s) ? '96' : s.placeOfSupply,
    },
    ItemList: s.items.map((i, index) => {
      const quantity = Number(i.quantity ?? 1);
      return {
        SlNo: String(index + 1),
        // Service codes (SAC) start with 99.
        IsServc: i.hsnCode?.startsWith('99') ? 'Y' : 'N',
        HsnCd: i.hsnCode,
        Qty: quantity,
        Unit: i.unitCode ?? 'OTH',
        UnitPrice: Number((n(i.taxableMinor) / quantity).toFixed(3)),
        TotAmt: n(i.taxableMinor),
        AssAmt: n(i.taxableMinor),
        GstRt: i.rateBp / 100,
        IgstAmt: n(i.igst),
        CgstAmt: n(i.cgst),
        SgstAmt: n(i.sgst),
        CesAmt: n(i.cess),
        TotItemVal: n(value(i)),
      };
    }),
    ValDtls: {
      AssVal: n(total((i) => i.taxableMinor)),
      IgstVal: n(total((i) => i.igst)),
      CgstVal: n(total((i) => i.cgst)),
      SgstVal: n(total((i) => i.sgst)),
      CesVal: n(total((i) => i.cess)),
      TotInvVal: n(total(value)),
    },
    ...(s.original && {
      RefDtls: {
        PrecDocDtls: [
          { InvNo: s.original.documentNo, InvDt: day(s.original.date) },
        ],
      },
    }),
  };
}

/** The e-way bill: the same document with the movement details. */
export const ewayBillJson = (s: EinvoiceSource, t: Transport) => ({
  ...einvoiceJson(s),
  EwbDtls: {
    TransId: t.transporterId,
    VehNo: t.vehicleNo,
    VehType: 'R',
    TransMode: '1',
    Distance: t.distanceKm,
  },
});
