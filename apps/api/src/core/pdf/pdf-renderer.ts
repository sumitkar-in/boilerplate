import PDFDocument from 'pdfkit';
import { fontBytes, FONT_KEYS, type FontKey } from './pdf-fonts';
import {
  PdfDocumentError,
  cellText,
  checkDocument,
  columnWidths,
  defaultAlign,
  drawable,
  pageGeometry,
  paginateRows,
  type CellContext,
} from './pdf-layout';
import type {
  PdfAlign,
  PdfBlock,
  PdfBrand,
  PdfCell,
  PdfColumn,
  PdfDocument,
  PdfLimits,
} from './pdf.types';

export interface RenderOptions {
  limits: PdfLimits;
  exponentOf: (currency: string) => number;
  /** Stamped in the page footer and the file properties; passed in so output is reproducible. */
  now: Date;
}

type Pdf = InstanceType<typeof PDFDocument>;
type Glyphs = { hasGlyphForCodePoint(cp: number): boolean };

const INK = '#1f2933';
const MUTED = '#6b7280';
const RULE = '#d1d5db';
const PAD_X = 4;
const PAD_Y = 3;
const BODY = 9;
const FOOTER_SPACE = 28;

/** Draws a document. Pure with respect to the outside world: no files except the embedded fonts, no network. */
export async function renderPdf(
  doc: PdfDocument,
  brand: PdfBrand,
  opts: RenderOptions,
): Promise<Buffer> {
  checkDocument(doc, opts.limits);
  const geo = pageGeometry(doc);
  const receipt = doc.size === 'receipt';
  const pdf = new PDFDocument({
    size: [geo.width, geo.height],
    margins: {
      top: geo.margin,
      bottom: geo.margin + FOOTER_SPACE,
      left: geo.margin,
      right: geo.margin,
    },
    bufferPages: true,
    autoFirstPage: false,
    info: {
      Title: doc.title,
      Producer: 'Workspace OS',
      Creator: brand.name,
      CreationDate: opts.now,
    },
  });
  for (const key of FONT_KEYS) pdf.registerFont(key, fontBytes(key));

  const ctx: CellContext = {
    locale: doc.locale,
    exponentOf: opts.exponentOf,
    maxChars: opts.limits.maxCellChars,
  };
  const left = geo.margin;
  const width = geo.width - 2 * geo.margin;
  const bottom = geo.height - geo.margin - FOOTER_SPACE;
  let headerBottom = geo.margin;
  let pages = 0;

  /** The face for this text: plain or bold, Latin or Latin Extended, whichever has every glyph. */
  const face = (
    text: string,
    bold: boolean,
  ): { key: FontKey; text: string } => {
    const order: FontKey[] = bold
      ? ['bold', 'boldExt']
      : ['regular', 'regularExt'];
    for (const key of order) {
      pdf.font(key);
      const g = glyphs(pdf);
      if (
        [...text].every(
          (c) => c === '\n' || g.hasGlyphForCodePoint(c.codePointAt(0)!),
        )
      )
        return { key, text };
    }
    pdf.font(order[0]);
    const g = glyphs(pdf);
    return {
      key: order[0],
      text: drawable(text, (cp) => g.hasGlyphForCodePoint(cp)),
    };
  };
  const setFont = (text: string, bold: boolean, size: number) => {
    const f = face(text, bold);
    pdf.font(f.key).fontSize(size);
    return f.text;
  };
  const heightOf = (text: string, w: number, bold: boolean, size: number) => {
    const t = setFont(text, bold, size);
    return t ? pdf.heightOfString(t, { width: w }) : 0;
  };
  const write = (
    text: string,
    x: number,
    y: number,
    w: number,
    o: { bold?: boolean; size?: number; color?: string; align?: PdfAlign },
  ) => {
    const t = setFont(text, o.bold ?? false, o.size ?? BODY);
    pdf
      .fillColor(o.color ?? INK)
      .text(t, x, y, { width: w, align: o.align ?? 'left' });
  };

  const drawHeader = () => {
    let y: number = geo.margin;
    let x = left;
    if (brand.logo && !receipt) {
      try {
        pdf.image(brand.logo, left, y, { fit: [44, 44] });
        x = left + 54;
      } catch {
        // An unreadable image is skipped; the name alone still identifies the company.
      }
    }
    const textWidth = left + width - x;
    if (brand.logo && receipt && doc.receiptLogo) {
      try {
        pdf.image(brand.logo, left, y, {
          fit: [width, 36],
          align: 'center',
        });
        y += 40;
      } catch {
        // As above: the name alone will do.
      }
    }
    write(brand.name, x, y, textWidth, {
      bold: true,
      size: receipt ? 11 : 14,
      color: brand.color,
      align: receipt ? 'center' : 'left',
    });
    y = pdf.y + 1;
    for (const line of brand.lines) {
      write(line, x, y, textWidth, {
        size: receipt ? 7 : 8,
        color: MUTED,
        align: receipt ? 'center' : 'left',
      });
      y = pdf.y;
    }
    y = Math.max(y, geo.margin + (brand.logo && !receipt ? 46 : 0)) + 6;
    pdf
      .moveTo(left, y)
      .lineTo(left + width, y)
      .lineWidth(1.2)
      .strokeColor(brand.color)
      .stroke();
    headerBottom = y + 10;
    pdf.x = left;
    pdf.y = headerBottom;
  };
  pdf.on('pageAdded', () => {
    pages += 1;
    if (pages > opts.limits.maxPages)
      throw new PdfDocumentError(
        `The document runs past ${opts.limits.maxPages} pages; narrow the report`,
        true,
      );
    drawHeader();
  });

  const room = () => bottom - pdf.y;
  const need = (h: number) => {
    if (h > room()) pdf.addPage();
  };

  const drawTable = (b: Extract<PdfBlock, { type: 'table' }>) => {
    if (b.rows.length === 0 && !b.footerRows?.length) {
      write(b.emptyText ?? '-', left, pdf.y, width, { color: MUTED });
      pdf.moveDown(0.5);
      return;
    }
    const widths = columnWidths(b.columns, width);
    // A column reads best aligned by what it holds, headers included, unless the module says otherwise.
    const aligns = b.columns.map(
      (c) =>
        c.align ??
        defaultAlign(
          [...b.rows, ...(b.footerRows ?? [])]
            .map((r) => r[c.key])
            .find((v) => v !== null && v !== undefined && v !== ''),
        ),
    );
    const all = [...b.rows, ...(b.footerRows ?? [])];
    const text = all.map((r) => b.columns.map((c) => cellText(r[c.key], ctx)));
    const bold = (i: number) =>
      i >= b.rows.length || b.rowStyles?.[i] === 'bold';
    const rowH = text.map(
      (cells, i) =>
        Math.max(
          ...cells.map((t, c) =>
            heightOf(t, widths[c] - 2 * PAD_X, bold(i), BODY),
          ),
        ) +
        2 * PAD_Y,
    );
    const headH =
      Math.max(
        ...b.columns.map((c, i) =>
          heightOf(c.header, widths[i] - 2 * PAD_X, true, BODY),
        ),
      ) +
      2 * PAD_Y;
    const first = room() - headH;
    const next = bottom - headerBottom - headH;
    // The header needs room for at least one row, or the table starts on a fresh page.
    if (first < (rowH[0] ?? 0)) pdf.addPage();
    const pageOf = paginateRows(rowH, bottom - pdf.y - headH, next);
    const drawHead = () => {
      let x = left;
      const y = pdf.y;
      pdf.rect(left, y, width, headH).fill(brand.color);
      b.columns.forEach((c: PdfColumn, i) => {
        write(c.header, x + PAD_X, y + PAD_Y, widths[i] - 2 * PAD_X, {
          bold: true,
          color: '#ffffff',
          align: aligns[i],
        });
        x += widths[i];
      });
      pdf.y = y + headH;
    };
    let current = 0;
    drawHead();
    all.forEach((row, i) => {
      if (pageOf[i] !== current) {
        current = pageOf[i];
        pdf.addPage();
        drawHead();
      }
      const y = pdf.y;
      if (i % 2 === 1 && !bold(i))
        pdf.rect(left, y, width, rowH[i]).fill('#f5f7fa');
      if (i === b.rows.length && b.footerRows?.length)
        pdf
          .moveTo(left, y)
          .lineTo(left + width, y)
          .lineWidth(0.8)
          .strokeColor(INK)
          .stroke();
      let x = left;
      b.columns.forEach((c, k) => {
        write(text[i][k], x + PAD_X, y + PAD_Y, widths[k] - 2 * PAD_X, {
          bold: bold(i),
          align: aligns[k],
        });
        x += widths[k];
      });
      pdf.y = y + rowH[i];
      pdf
        .moveTo(left, pdf.y)
        .lineTo(left + width, pdf.y)
        .lineWidth(0.3)
        .strokeColor(RULE)
        .stroke();
    });
    pdf.moveDown(0.6);
  };

  const drawKeyValues = (b: Extract<PdfBlock, { type: 'keyValues' }>) => {
    const cols = receipt ? 1 : (b.columns ?? 2);
    const colW = width / cols;
    for (let i = 0; i < b.rows.length; i += cols) {
      const chunk = b.rows.slice(i, i + cols);
      const heights = chunk.map((r) =>
        heightOf(
          `${r.label}: ${cellText(r.value, ctx)}`,
          colW - 6,
          false,
          BODY,
        ),
      );
      need(Math.max(...heights) + 4);
      const y = pdf.y;
      chunk.forEach((r, k) => {
        const x = left + k * colW;
        write(r.label, x, y, colW - 6, { size: 7.5, color: MUTED });
        write(cellText(r.value, ctx), x, pdf.y, colW - 6, { bold: true });
      });
      pdf.y = y + Math.max(...heights) + 12;
    }
    pdf.moveDown(0.3);
  };

  const drawTotals = (b: Extract<PdfBlock, { type: 'totals' }>) => {
    const boxW = receipt ? width : Math.min(240, width);
    const x = left + width - boxW;
    for (const r of b.rows) {
      const value = cellText(r.value, ctx);
      const h =
        Math.max(
          heightOf(r.label, boxW * 0.5, !!r.strong, BODY),
          heightOf(value, boxW * 0.5, !!r.strong, BODY),
        ) + 4;
      need(h);
      const y = pdf.y;
      if (r.strong)
        pdf
          .moveTo(x, y)
          .lineTo(x + boxW, y)
          .lineWidth(0.8)
          .strokeColor(INK)
          .stroke();
      write(r.label, x, y + 2, boxW * 0.5, { bold: r.strong });
      write(value, x + boxW * 0.5, y + 2, boxW * 0.5, {
        bold: r.strong,
        align: 'right',
      });
      pdf.y = y + h;
    }
    pdf.moveDown(0.4);
  };

  const drawBlock = (b: PdfBlock) => {
    switch (b.type) {
      case 'heading': {
        const t = cleanedText(b.text);
        need(heightOf(t, width, true, 11) + 10);
        write(t, left, pdf.y + 4, width, {
          bold: true,
          size: 11,
          color: brand.color,
        });
        pdf.moveDown(0.4);
        break;
      }
      case 'text': {
        const t = cleanedText(b.text);
        need(heightOf(t, width, false, BODY) + 4);
        write(t, left, pdf.y, width, {
          color: b.muted ? MUTED : INK,
          align: b.align,
        });
        pdf.moveDown(0.4);
        break;
      }
      case 'keyValues':
        drawKeyValues(b);
        break;
      case 'table':
        drawTable(b);
        break;
      case 'totals':
        drawTotals(b);
        break;
      case 'spacer':
        pdf.y += b.height ?? 10;
        break;
      case 'pageBreak':
        pdf.addPage();
        break;
      case 'image': {
        need(b.size + 14);
        const y = pdf.y;
        pdf.image(b.image, left, y, { fit: [b.size, b.size] });
        pdf.x = left;
        pdf.y = y + b.size + 2;
        if (b.caption)
          write(cleanedText(b.caption), left, pdf.y, width, { color: MUTED });
        pdf.x = left;
        pdf.moveDown(0.4);
        break;
      }
      case 'signature': {
        const boxW = Math.min(180, width);
        const x = left + width - boxW;
        need(70);
        if (b.image) {
          try {
            pdf.image(b.image, x, pdf.y, {
              fit: [boxW, 40],
              align: 'right',
            });
          } catch {
            // An unreadable image leaves the space to sign by hand.
          }
        }
        let y = pdf.y + 44;
        if (b.name) {
          write(cleanedText(b.name), x, y, boxW, { align: 'right' });
          y = pdf.y;
        }
        write('Authorised signatory', x, y, boxW, {
          color: MUTED,
          align: 'right',
        });
        pdf.x = left;
        pdf.moveDown(0.4);
        break;
      }
    }
  };
  const cleanedText = (t: string) => cellText(t, ctx);

  const footers = () => {
    const range = pdf.bufferedPageRange();
    for (let i = 0; i < range.count; i += 1) {
      pdf.switchToPage(range.start + i);
      (pdf.page.margins as { bottom: number }).bottom = 0; // writing in the footer must not start a new page
      const y = geo.height - geo.margin - FOOTER_SPACE + 8;
      pdf
        .moveTo(left, y)
        .lineTo(left + width, y)
        .lineWidth(0.4)
        .strokeColor(RULE)
        .stroke();
      const stamp = `${opts.now.toISOString().slice(0, 10)}  Page ${i + 1} of ${range.count}`;
      write(stamp, left, y + 4, width, {
        size: 7,
        color: MUTED,
        align: 'right',
      });
      if (doc.footerNote)
        write(cellText(doc.footerNote, ctx), left, y + 4, width * 0.7, {
          size: 7,
          color: MUTED,
        });
      if (doc.watermark) {
        pdf.save();
        pdf.rotate(-35, { origin: [geo.width / 2, geo.height / 2] });
        pdf.fillOpacity(0.08);
        write(cellText(doc.watermark, ctx), 0, geo.height / 2 - 30, geo.width, {
          bold: true,
          size: 64,
          color: '#000000',
          align: 'center',
        });
        pdf.restore();
      }
    }
  };

  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    pdf.on('data', (c: Buffer) => chunks.push(c));
    pdf.on('end', () => resolve(Buffer.concat(chunks)));
    pdf.on('error', reject);
    try {
      pdf.addPage();
      write(cellText(doc.title, ctx), left, pdf.y, width, {
        bold: true,
        size: receipt ? 11 : 16,
        align: receipt ? 'center' : 'left',
      });
      if (doc.subtitle)
        write(cellText(doc.subtitle, ctx), left, pdf.y, width, {
          size: BODY,
          color: MUTED,
          align: receipt ? 'center' : 'left',
        });
      pdf.moveDown(0.8);
      for (const b of doc.blocks) drawBlock(b);
      footers();
      pdf.end();
    } catch (e) {
      reject(e instanceof Error ? e : new Error(String(e)));
    }
  });
}

function glyphs(pdf: Pdf): Glyphs {
  return (pdf as unknown as { _font: { font: Glyphs } })._font.font;
}

export type { PdfCell };
