import type { PdfBlock } from '../../../core/pdf';

/** One stored tax line of a posted document: the tax on one item, by component (CGST, SGST, IGST, ...). */
export interface TaxBreakupLine {
  itemNo: number;
  component: string;
  label: string;
  rateBp: number;
  supply: string;
  baseMinor: string;
  amountMinor: string;
}

const pct = (bp: number) => `${(bp / 100).toFixed(bp % 100 === 0 ? 0 : 2)}%`;

/** Intra-state supplies are split into CGST and SGST; inter-state supplies carry a single IGST. */
const supplyNote = (supply: string) =>
  supply === 'between'
    ? 'Inter-state supply: tax charged as IGST'
    : 'Intra-state supply: tax charged as CGST + SGST';

/**
 * The tax of a document broken up by item and component, so a reader sees each CGST / SGST / IGST amount on
 * its taxable base. Nothing for a document without tax lines.
 */
export function taxBreakupBlocks(
  lines: readonly TaxBreakupLine[],
  currency: string,
): PdfBlock[] {
  if (lines.length === 0) return [];
  const m = (minor: string) => ({ money: { minor, currency } });
  const total = lines.reduce((s, l) => s + BigInt(l.amountMinor), 0n);
  return [
    { type: 'spacer', height: 8 },
    { type: 'text', text: `Tax breakup. ${supplyNote(lines[0].supply)}` },
    {
      type: 'table',
      columns: [
        { key: 'item', header: 'Item', weight: 1, align: 'right' },
        { key: 'tax', header: 'Tax', weight: 4 },
        { key: 'base', header: 'Taxable amount', weight: 3, align: 'right' },
        { key: 'amount', header: 'Tax amount', weight: 3, align: 'right' },
      ],
      rows: lines.map((l) => ({
        item: String(l.itemNo),
        tax: `${l.label || l.component} @ ${pct(l.rateBp)}`,
        base: m(l.baseMinor),
        amount: m(l.amountMinor),
      })),
      footerRows: [{ tax: 'Total tax', amount: m(total.toString()) }],
    },
  ];
}
