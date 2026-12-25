/** What a model reads off a supplier's bill, kept only where the bill itself shows it. */

export const BILL_SCHEMA = {
  type: 'object',
  properties: {
    supplier: { type: 'string' },
    billNo: { type: 'string' },
    date: { type: 'string' },
    lines: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          description: { type: 'string' },
          quantity: { type: 'string' },
          unitPrice: { type: 'string' },
        },
        required: ['description', 'quantity', 'unitPrice'],
      },
    },
  },
  required: ['supplier', 'billNo', 'date', 'lines'],
};

export const BILL_PROMPT = [
  "You read the text of a supplier's bill and answer with JSON only.",
  '"supplier" is the seller, "billNo" the invoice number, "date" the invoice date as YYYY-MM-DD.',
  '"lines" lists the goods bought: description, quantity and price of one unit. Leave out totals and tax lines.',
  'Copy values from the text. Use an empty string for what is not there.',
].join('\n');

export type ScannedBill = {
  supplier: string;
  billNo: string;
  date: string;
  lines: Array<{ description: string; quantity: string; unitPrice: string }>;
};

const flat = (s: string) => s.toLowerCase().replace(/\s+/g, ' ');
const numbers = (s: string) =>
  [...(s.match(/\d[\d,]*(\.\d+)?/g) ?? [])].map((n: string) =>
    Number(n.replaceAll(',', '')),
  );
const text = (v: unknown, max: number) =>
  typeof v === 'string' ? v.trim().slice(0, max) : '';

export function readBill(
  answer: string,
  source: string,
  maxLines: number,
): ScannedBill | null {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(answer) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (!raw || !Array.isArray(raw.lines)) return null;
  const page = flat(source);
  const known = new Set(numbers(source));
  const written = (v: unknown, max: number) => {
    const s = text(v, max);
    return s && page.includes(flat(s)) ? s : '';
  };
  const amount = (v: unknown) => {
    const [n] = numbers(text(v, 30));
    return n !== undefined && known.has(n) ? String(n) : '';
  };
  const date = text(raw.date, 10);
  return {
    supplier: written(raw.supplier, 200),
    billNo: written(raw.billNo, 64),
    date:
      /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date))
        ? date
        : '',
    lines: (raw.lines as Array<Record<string, unknown>>)
      .slice(0, maxLines)
      .map((l) => ({
        description: written(l?.description, 200),
        quantity: amount(l?.quantity),
        unitPrice: amount(l?.unitPrice),
      }))
      .filter((l) => l.description),
  };
}
