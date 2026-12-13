import type { PdfBlock, PdfCell, PdfDocument } from '../../../core/pdf';

type Ledger = { code: string; name: string; amountMinor: string };
type Node = {
  name: string;
  amountMinor: string;
  ledgers: Ledger[];
  children: Node[];
};
type Section = { totalMinor: string; groups: Node[] };

const money = (minor: string, currency: string): PdfCell => ({
  money: { minor, currency },
});
const INDENT = '    ';

/** A statement section as table rows: each group in bold with its ledgers and sub-groups indented under it. */
export function sectionRows(
  section: Section,
  currency: string,
  depth = 0,
): { rows: Array<Record<string, PdfCell>>; styles: Array<'normal' | 'bold'> } {
  const rows: Array<Record<string, PdfCell>> = [];
  const styles: Array<'normal' | 'bold'> = [];
  const walk = (nodes: Node[], d: number) => {
    for (const n of nodes) {
      rows.push({
        name: INDENT.repeat(d) + n.name,
        amount: money(n.amountMinor, currency),
      });
      styles.push('bold');
      for (const l of n.ledgers) {
        rows.push({
          name: `${INDENT.repeat(d + 1)}${l.code} ${l.name}`,
          amount: money(l.amountMinor, currency),
        });
        styles.push('normal');
      }
      walk(n.children, d + 1);
    }
  };
  walk(section.groups, depth);
  return { rows, styles };
}

const period = (from: string | null, to: string | null) =>
  [from && `From ${from}`, to && `To ${to}`].filter(Boolean).join('  ') ||
  'All dates';

const columns = (t: { particulars: string; amount: string }) => [
  { key: 'name', header: t.particulars, weight: 5 },
  { key: 'amount', header: t.amount, weight: 2 },
];
const LABELS = { particulars: 'Particulars', amount: 'Amount' };

function sectionBlock(title: string, s: Section, currency: string): PdfBlock[] {
  const { rows, styles } = sectionRows(s, currency);
  return [
    { type: 'heading', text: title },
    {
      type: 'table',
      columns: columns(LABELS),
      rows,
      rowStyles: styles,
      footerRows: [
        {
          name: `Total ${title.toLowerCase()}`,
          amount: money(s.totalMinor, currency),
        },
      ],
      emptyText: 'No entries',
    },
  ];
}

export interface ProfitLossReport {
  currency: string;
  from: string | null;
  to: string | null;
  income: Section;
  expense: Section;
  profitMinor: string;
}

export function profitLossPdf(
  r: ProfitLossReport,
  locale: string,
): PdfDocument {
  const profit = BigInt(r.profitMinor);
  return {
    title: 'Profit and loss',
    subtitle: period(r.from, r.to),
    locale,
    fileName: 'profit-and-loss',
    blocks: [
      ...sectionBlock('Income', r.income, r.currency),
      ...sectionBlock('Expense', r.expense, r.currency),
      {
        type: 'totals',
        rows: [
          {
            label: profit >= 0n ? 'Net profit' : 'Net loss',
            value: money(r.profitMinor, r.currency),
            strong: true,
          },
        ],
      },
    ],
  };
}

export interface BalanceSheetReport {
  currency: string;
  asOf: string | null;
  assets: Section;
  liabilities: Section;
  equity: Section;
  profitToDateMinor: string;
  equityTotalMinor: string;
  liabilitiesAndEquityMinor: string;
  balanced: boolean;
}

export function balanceSheetPdf(
  r: BalanceSheetReport,
  locale: string,
): PdfDocument {
  return {
    title: 'Balance sheet',
    subtitle: r.asOf ? `As of ${r.asOf}` : 'To date',
    locale,
    fileName: 'balance-sheet',
    blocks: [
      ...sectionBlock('Assets', r.assets, r.currency),
      ...sectionBlock('Liabilities', r.liabilities, r.currency),
      ...sectionBlock('Equity', r.equity, r.currency),
      {
        type: 'totals',
        rows: [
          {
            label: 'Profit to date',
            value: money(r.profitToDateMinor, r.currency),
          },
          {
            label: 'Total equity',
            value: money(r.equityTotalMinor, r.currency),
          },
          {
            label: 'Liabilities and equity',
            value: money(r.liabilitiesAndEquityMinor, r.currency),
            strong: true,
          },
        ],
      },
      ...(r.balanced
        ? []
        : [
            {
              type: 'text' as const,
              text: 'The books do not balance: contact support.',
            },
          ]),
    ],
  };
}

export interface TrialBalanceReport {
  currency: string;
  from: string | null;
  to: string | null;
  rows: Array<{
    code: string;
    name: string;
    groupName: string;
    openingDebitMinor: string;
    openingCreditMinor: string;
    debitMinor: string;
    creditMinor: string;
    closingDebitMinor: string;
    closingCreditMinor: string;
  }>;
  totals: Record<string, string>;
  balanced: boolean;
}

export function trialBalancePdf(
  r: TrialBalanceReport,
  locale: string,
): PdfDocument {
  const m = (v: string) => money(v, r.currency);
  return {
    title: 'Trial balance',
    subtitle: period(r.from, r.to),
    locale,
    size: 'A4',
    orientation: 'landscape',
    fileName: 'trial-balance',
    blocks: [
      {
        type: 'table',
        columns: [
          { key: 'name', header: 'Ledger', weight: 4 },
          { key: 'group', header: 'Group', weight: 3 },
          { key: 'od', header: 'Opening Dr', weight: 2 },
          { key: 'oc', header: 'Opening Cr', weight: 2 },
          { key: 'd', header: 'Debit', weight: 2 },
          { key: 'c', header: 'Credit', weight: 2 },
          { key: 'cd', header: 'Closing Dr', weight: 2 },
          { key: 'cc', header: 'Closing Cr', weight: 2 },
        ],
        rows: r.rows.map((x) => ({
          name: `${x.code} ${x.name}`,
          group: x.groupName,
          od: m(x.openingDebitMinor),
          oc: m(x.openingCreditMinor),
          d: m(x.debitMinor),
          c: m(x.creditMinor),
          cd: m(x.closingDebitMinor),
          cc: m(x.closingCreditMinor),
        })),
        footerRows: [
          {
            name: 'Total',
            od: m(r.totals.openingDebitMinor),
            oc: m(r.totals.openingCreditMinor),
            d: m(r.totals.debitMinor),
            c: m(r.totals.creditMinor),
            cd: m(r.totals.closingDebitMinor),
            cc: m(r.totals.closingCreditMinor),
          },
        ],
        emptyText: 'No ledgers',
      },
    ],
  };
}
