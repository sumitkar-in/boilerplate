import type { PdfDocument } from '../../../core/pdf';
import type { ExportTable } from '../domain/export-table';

/** A title above this many columns does not fit a portrait page. */
const PORTRAIT_COLUMNS = 5;

export const toPdf = (table: ExportTable): PdfDocument => {
  const columns = table.columns.filter((c) => !c.wideOnly);
  return {
    title: table.title,
    subtitle: table.subtitle,
    locale: 'en-IN',
    orientation: columns.length > PORTRAIT_COLUMNS ? 'landscape' : 'portrait',
    blocks: [
      {
        type: 'table',
        columns: columns.map((c) => ({
          key: c.key,
          header: c.header,
          align: c.money ? 'right' : 'left',
        })),
        rows: table.rows,
        emptyText: 'Nothing to show',
      },
    ],
  };
};
