import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, asc, eq, lte, sql } from 'drizzle-orm';
import { AuditLogService } from '../../core/common/audit-log.service';
import { parseCsv } from '../../core/common/csv';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { currency, parse, toMajorString, money } from '../../core/money';
import { CompanyProfileService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  Gstr2bError,
  documentId,
  documentKey,
  heldCredit,
  matchGstr2b,
  parseGstr2b,
  type Gstr2bDocument,
  type Match,
} from './domain/gstr2b';
import { xlsxRows } from './domain/xlsx';
import type { Gstr2bQueryDto } from './dto/gstr2b.dto';
import { acGstr2bLine } from './entities/gstr2b';
import { acSettings } from './entities/voucher';
import { GstReturnsService } from './gst-returns.service';
import {
  GST_RETURN_RULES,
  type GstReturnData,
  type TaxHead,
} from './rules/returns/gstr';
import { ACCOUNTING_CSV_LIMITS as L } from './jobs/accounting-csv.types';

/** Amounts are written the Indian way in these files: 1,23,456.78. */
const AMOUNT_LOCALE = 'en-IN';

@Injectable()
export class Gstr2bService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly company: CompanyProfileService,
    private readonly returns: GstReturnsService,
    private readonly config: ConfigService,
    private readonly audit: AuditLogService,
  ) {}

  async gstin(tenant: TenantContext, given?: string) {
    const gstin = given ?? (await this.company.get(tenant)).gstNumber;
    if (!gstin)
      throw new ConflictException('Set a GSTIN on the company, or give one');
    return gstin;
  }

  /** Worker side. A month is replaced as a whole, so importing it again never doubles a row. */
  async import(
    tenant: TenantContext,
    input: { period: string; gstin: string; csv?: string; xlsx?: string },
  ) {
    const rows = input.xlsx
      ? await xlsxRows(Buffer.from(input.xlsx, 'base64'), {
          maxRows: L.maxImportRows,
          maxColumns: L.maxImportColumns,
          maxUnpackedBytes: L.maxXlsxUnpackedBytes,
        })
      : parseCsv(input.csv ?? '');
    const lines = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const code = await this.currencyOf(tx);
        let parsed: ReturnType<typeof parseGstr2b>;
        try {
          parsed = parseGstr2b(
            rows,
            (text) => parse(text, AMOUNT_LOCALE, currency(code)).minor,
          );
        } catch (e) {
          if (e instanceof Gstr2bError)
            throw new BadRequestException(e.message);
          throw e;
        }
        if (!parsed.length)
          throw new BadRequestException('The file has no documents');
        await tx
          .delete(acGstr2bLine)
          .where(
            and(
              eq(acGstr2bLine.gstin, input.gstin),
              eq(acGstr2bLine.period, input.period),
            ),
          );
        for (let i = 0; i < parsed.length; i += L.exportPageSize)
          await tx.insert(acGstr2bLine).values(
            parsed.slice(i, i + L.exportPageSize).map((p) => ({
              ...p,
              documentKey: documentKey(p.documentNo),
              gstin: input.gstin,
              period: input.period,
              currency: code,
            })),
          );
        return parsed.length;
      }),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.gstr2b.imported',
      metadata: { period: input.period, lines },
    });
    return { period: input.period, lines };
  }

  async reconcile(tenant: TenantContext, q: Gstr2bQueryDto) {
    const gstin = await this.gstin(tenant, q.gstin);
    const [year, month] = q.period.split('-').map(Number);
    const from = `${q.period}-01`;
    const to = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    const { statement, code } = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => ({
        code: await this.currencyOf(db),
        statement: await db
          .select()
          .from(acGstr2bLine)
          .where(
            and(
              eq(acGstr2bLine.gstin, gstin),
              eq(acGstr2bLine.period, q.period),
            ),
          )
          .orderBy(
            asc(acGstr2bLine.supplierGstin),
            asc(acGstr2bLine.documentKey),
          ),
      }),
    );
    const books = await this.books(tenant, gstin, { from, to });
    const all = matchGstr2b(
      books,
      statement.map((s) => ({
        ...s,
        documentType: s.documentType as Gstr2bDocument['documentType'],
      })),
      {
        minor: BigInt(
          this.config.get<number>('ACCOUNTING_GSTR2B_TOLERANCE_MINOR')!,
        ),
        days: this.config.get<number>('ACCOUNTING_GSTR2B_DATE_TOLERANCE_DAYS')!,
      },
    );
    const counts = { matched: 0, mismatched: 0, only_books: 0, only_2b: 0 };
    for (const m of all) counts[m.status] += 1;
    const shown = q.status ? all.filter((m) => m.status === q.status) : all;
    const { limit = 50, offset = 0 } = q;
    const major = (minor: bigint) =>
      toMajorString(money(minor, currency(code)));
    return {
      gstin,
      currency: code,
      imported: statement.length,
      counts,
      total: shown.length,
      limit,
      offset,
      rows: shown.slice(offset, offset + limit).map((m) => row(m, major)),
    };
  }

  /**
   * Credit in the books up to the month's end that no imported GSTR-2B offers, by head; null when none has been
   * imported. Purchases from before the first imported month are taken as checked.
   */
  async held(tenant: TenantContext, gstin: string, period: string) {
    const lines = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          period: acGstr2bLine.period,
          supplierGstin: acGstr2bLine.supplierGstin,
          documentType: acGstr2bLine.documentType,
          documentNo: acGstr2bLine.documentNo,
          itcAvailable: acGstr2bLine.itcAvailable,
        })
        .from(acGstr2bLine)
        .where(
          and(eq(acGstr2bLine.gstin, gstin), lte(acGstr2bLine.period, period)),
        ),
    );
    if (lines.length === 0) return null;
    const first = lines.map((l) => l.period).sort()[0];
    const [year, month] = period.split('-').map(Number);
    const to = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    const books = await this.returns.purchases(tenant, gstin, {
      from: `${first}-01`,
      to,
    });
    return heldCredit(
      books,
      new Set(lines.filter((l) => l.itcAvailable).map(documentId)),
      await this.givenBack(tenant, gstin, to),
    );
  }

  /** Credit reversed and not taken again up to a day, by document and head, as its journals were posted. */
  private async givenBack(tenant: TenantContext, gstin: string, to: string) {
    const { heads } = GST_RETURN_RULES.resolve<GstReturnData>(
      'accounting.gst.returns',
      to,
    ).data;
    const { rows } = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.execute(sql`
        SELECT doc.buyer_gstin AS "supplierGstin", doc.document_no AS "documentNo",
               lower(t.component) AS component,
               sum(CASE WHEN a.kind = 'reversal' THEN a.amount_minor ELSE -a.amount_minor END)::text AS minor
        FROM ac_itc_adjustments a
        JOIN ac_tax_lines t ON t.id = a.tax_line_id
        JOIN ac_tax_documents doc ON doc.voucher_id = t.voucher_id
        JOIN ac_voucher_drafts d ON d.id = a.draft_id AND d.status = 'posted'
        JOIN ac_vouchers v ON v.id = d.voucher_id
        WHERE doc.seller_gstin = ${gstin} AND doc.buyer_gstin IS NOT NULL
          AND v.voucher_date <= ${to}::date
          AND NOT EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = v.id
            AND r.voucher_date <= ${to}::date)
        GROUP BY 1, 2, 3`),
    );
    const back = new Map<string, Record<TaxHead, bigint>>();
    for (const row of rows as Array<{
      supplierGstin: string;
      documentNo: string | null;
      component: string;
      minor: string;
    }>) {
      const head = heads[row.component];
      if (!head) continue;
      const id = documentId({
        supplierGstin: row.supplierGstin,
        documentType: 'invoice',
        documentNo: row.documentNo ?? '',
      });
      const sums = back.get(id) ?? { igst: 0n, cgst: 0n, sgst: 0n, cess: 0n };
      sums[head] += BigInt(row.minor);
      back.set(id, sums);
    }
    return back;
  }

  /** Purchases from registered suppliers as posted in the month; reversed ones are not in the books. */
  private async books(
    tenant: TenantContext,
    gstin: string,
    range: { from: string; to: string },
  ): Promise<Gstr2bDocument[]> {
    const documents = await this.returns.purchases(tenant, gstin, range);
    return documents.map((d) => {
      const sum = (pick: (i: (typeof d.items)[number]) => bigint) =>
        d.items.reduce((s, i) => s + pick(i), 0n);
      return {
        supplierGstin: d.buyerGstin!,
        documentType: d.kind === 'purchase_return' ? 'credit_note' : 'invoice',
        documentNo: d.documentNo,
        documentDate: d.date,
        taxableMinor: sum((i) => i.taxableMinor),
        igstMinor: sum((i) => i.tax.igst),
        cgstMinor: sum((i) => i.tax.cgst),
        sgstMinor: sum((i) => i.tax.sgst),
        cessMinor: sum((i) => i.tax.cess),
      };
    });
  }

  private async currencyOf(
    db: Parameters<Parameters<TenantDbService['withTenantDb']>[1]>[0],
  ) {
    const [s] = await db
      .select({ currency: acSettings.baseCurrency })
      .from(acSettings);
    if (!s?.currency)
      throw new ConflictException('Set the base currency first');
    return s.currency;
  }
}

function row(m: Match, major: (minor: bigint) => string) {
  const side = (d?: Gstr2bDocument) =>
    d
      ? {
          date: d.documentDate,
          taxable: major(d.taxableMinor),
          tax: major(d.igstMinor + d.cgstMinor + d.sgstMinor + d.cessMinor),
        }
      : null;
  const d = (m.statement ?? m.books)!;
  return {
    status: m.status,
    differences: m.differences,
    supplierGstin: d.supplierGstin,
    documentType: d.documentType,
    documentNo: d.documentNo,
    books: side(m.books),
    statement: side(m.statement),
    itcAvailable: m.statement?.itcAvailable ?? null,
  };
}
