import { safeFileName, type PdfService } from '../../../core/pdf';
import type { PdfDocument } from '../../../core/pdf/pdf.types';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import type { ReportExportDto } from '../dto/report.dto';
import { toCsv } from '../../../core/common/csv';
import { majorText } from '../domain/format';
import { xlsx, type Cell } from '../domain/xlsx';
import type { Table } from '../report-tables.service';

const heading = (key: string) => key.replace(/^./, (c) => c.toUpperCase());

/** The header, the rows and a totals row, with money as plain decimals. */
function cells(t: Table): Cell[][] {
  const cell = (type: string, value: string | undefined): Cell => {
    if (value === undefined) return '';
    if (type === 'money') return { number: majorText(value, t.currency) };
    return type === 'text' ? value : { number: value };
  };
  return [
    t.columns.map((c) => heading(c.key)),
    ...t.rows.map((r) => t.columns.map((c) => cell(c.type, r[c.key]))),
    t.columns.map((c, i) =>
      i === 0 ? 'Total' : cell(c.type, t.totals[c.key]),
    ),
  ];
}

/** A byte order mark makes a spreadsheet program read the file as UTF-8. */
export const reportCsv = (t: Table): Buffer =>
  Buffer.from(
    '\uFEFF' +
      toCsv(
        cells(t).map((row) =>
          row.map((c) => (typeof c === 'string' ? c : c.number)),
        ),
      ),
  );

export const reportXlsx = (t: Table): Buffer => xlsx(cells(t));

export function reportPdf(
  t: Table,
  title: string,
  range: string,
  locale: string,
): PdfDocument {
  const value = (type: string, v: string | undefined) =>
    v === undefined
      ? ''
      : type === 'money'
        ? { money: { minor: v, currency: t.currency } }
        : v;
  return {
    title,
    subtitle: range,
    locale,
    fileName: title,
    footerNote: 'This is a computer generated document',
    blocks: [
      {
        type: 'table',
        columns: t.columns.map((c, i) => ({
          key: c.key,
          header: heading(c.key),
          weight: i === 0 ? 3 : 2,
          ...(c.type === 'text' ? {} : { align: 'right' as const }),
        })),
        rows: [
          ...t.rows.map((r) =>
            Object.fromEntries(
              t.columns.map((c) => [c.key, value(c.type, r[c.key])]),
            ),
          ),
          Object.fromEntries(
            t.columns.map((c, i) => [
              c.key,
              i === 0 ? 'Total' : value(c.type, t.totals[c.key]),
            ]),
          ),
        ],
      },
    ],
  };
}

/** The file for a report in the asked format; the PDF is rendered by the caller's `PdfService`. */
export async function reportFile(
  pdf: PdfService,
  tenant: TenantContext,
  table: Table,
  q: ReportExportDto,
  groups: string[],
  lang?: string,
): Promise<{ name: string; content: Buffer }> {
  const title = `${q.kind}-by-${groups.join('-')}`;
  // `safeFileName` makes PDF names; the other formats take their own ending.
  const base = safeFileName(title, 'report').replace(/\.pdf$/, '');
  const name = `${base}.${q.format}`;
  if (q.format === 'csv') return { name, content: reportCsv(table) };
  if (q.format === 'xlsx') return { name, content: reportXlsx(table) };
  const doc = reportPdf(
    table,
    title,
    `${q.from} to ${q.to}`,
    pdf.localeFor(lang),
  );
  return { name, content: await pdf.render(tenant, doc) };
}
