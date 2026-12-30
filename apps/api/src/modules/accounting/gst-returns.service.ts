import { ConflictException, Injectable } from '@nestjs/common';
import {
  and,
  asc,
  eq,
  gte,
  inArray,
  lte,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import {
  BranchAccessService,
  CompanyProfileService,
  inScope,
} from '../../core/org';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { currency, money, toMajorString } from '../../core/money';
import {
  gstr1,
  gstr3b,
  type ItcEntry,
  gstReportColumns,
  GST_AMOUNTS as AMOUNTS,
  isOutward,
  register,
  totalTax,
  type ReportRow,
  type ReturnDocument,
} from './domain/gst-returns';
import type { GstReportDto } from './dto/gst-report.dto';
import {
  GST_RETURN_RULES,
  type GstReturnData,
  type TaxHead,
} from './rules/returns/gstr';
import { acParty } from './entities/party';
import {
  acTaxDocument,
  acTaxDocumentItem,
  acTaxLedgerMap,
  acTaxLine,
} from './entities/tax';
import { acVoucher } from './entities/voucher';

function groupBy<T>(rows: readonly T[], key: (row: T) => string) {
  const out = new Map<string, T[]>();
  for (const row of rows) {
    const at = key(row);
    const list = out.get(at);
    if (list) list.push(row);
    else out.set(at, [row]);
  }
  return out;
}

/** GST began on this day: nothing earlier can be in a set-off. */
const GST_START = '2017-07-01';

/** GST registers and return figures, summed from what was posted. Nothing is recalculated. */
@Injectable()
export class GstReturnsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly company: CompanyProfileService,
    private readonly access: BranchAccessService,
  ) {}

  async report(
    tenant: TenantContext,
    q: Omit<GstReportDto, 'limit' | 'offset'>,
  ) {
    const gstin = q.gstin ?? (await this.company.get(tenant)).gstNumber ?? '';
    const { documents, code, excluded, gstins } = await this.load(
      tenant,
      gstin,
      q,
    );
    const outward = q.report !== 'purchase-register';
    const rows: ReportRow[] =
      q.report === 'gstr1'
        ? gstr1(documents, (date) => this.limit(date))
        : q.report === 'gstr3b'
          ? gstr3b(documents, await this.itcEntries(tenant, gstin, q))
          : register(documents.filter((d) => isOutward(d) === outward));
    const major = (minor: bigint) =>
      toMajorString(money(minor, currency(code)));
    return {
      gstin,
      /** Every registration with documents in the period; '' is for documents with none. */
      gstins,
      currency: code,
      columns: gstReportColumns(q.report),
      /** Documents posted with tax before GST details were recorded: not in any figure here. */
      excluded,
      rows: rows.map((row): Record<string, string | number | null> => ({
        ...Object.fromEntries(
          Object.entries(row).map(([k, v]) => [
            k,
            typeof v === 'bigint' ? major(v) : (v ?? null),
          ]),
        ),
        ...Object.fromEntries(AMOUNTS.map((a) => [a, major(row[a] ?? 0n)])),
        totalTax: major(totalTax(row)),
      })),
    };
  }

  /**
   * Reversals and reclaims whose journal is posted and dated in the range (ADR 0141). One whose journal was
   * reversed by the range's end drops out; one from an earlier period, reversed inside this range, counts the
   * other way, as a cancelled document does, so a filed period never changes.
   */
  private async itcEntries(
    tenant: TenantContext,
    gstin: string,
    range: { from: string; to: string },
  ): Promise<ItcEntry[]> {
    const scope = await this.access.scope(tenant);
    const { heads, itcBoxes } = GST_RETURN_RULES.resolve<GstReturnData>(
      'accounting.gst.returns',
      range.to,
    ).data;
    const reversed = (when: SQL) =>
      sql`EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = v.id AND ${when})`;
    const found = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.execute(sql`
        SELECT a.kind, lower(t.component) AS component, v.branch_id AS "branchId",
               (CASE WHEN v.voucher_date < ${range.from}::date THEN -a.amount_minor
                     ELSE a.amount_minor END)::text AS minor
        FROM ac_itc_adjustments a
        JOIN ac_tax_lines t ON t.id = a.tax_line_id
        JOIN ac_voucher_drafts d ON d.id = a.draft_id AND d.status = 'posted'
        JOIN ac_vouchers v ON v.id = d.voucher_id
        JOIN ac_tax_documents doc ON doc.voucher_id = t.voucher_id
        WHERE doc.seller_gstin = ${gstin}
          AND (
            (v.voucher_date BETWEEN ${range.from}::date AND ${range.to}::date
              AND NOT ${reversed(sql`r.voucher_date <= ${range.to}::date`)})
            OR (v.voucher_date < ${range.from}::date
              AND ${reversed(sql`r.voucher_date BETWEEN ${range.from}::date AND ${range.to}::date`)})
          )`),
    );
    return (
      found.rows as Array<{
        kind: 'reversal' | 'reclaim';
        component: string;
        minor: string;
        branchId: string | null;
      }>
    )
      .filter((r) => inScope(scope, r.branchId))
      .flatMap((r) => {
        const head = heads[r.component];
        if (!head) return [];
        const boxes =
          r.kind === 'reversal'
            ? [itcBoxes.reversal]
            : [itcBoxes.reclaim, itcBoxes.available];
        return boxes.map((box) => ({ box, head, minor: BigInt(r.minor) }));
      });
  }

  /** Standing purchases from registered suppliers dated in the range. */
  async purchases(
    tenant: TenantContext,
    gstin: string,
    range: { from: string; to: string },
  ) {
    const { documents } = await this.load(tenant, gstin, {
      ...range,
      report: 'purchase-register',
    });
    return documents.filter(
      (d) => !isOutward(d) && !d.cancelled && d.buyerGstin,
    );
  }

  /**
   * Every tax line up to a day with the sign a return gives it: returns and cancellations count the other
   * way. What the set-off adds up.
   */
  async taxMovements(tenant: TenantContext, gstin: string, to: string) {
    const { movements, code } = await this.load(tenant, gstin, {
      from: GST_START,
      to,
      report: 'gstr3b',
    });
    return { movements, code };
  }

  private limit(date: string): bigint {
    return BigInt(
      GST_RETURN_RULES.resolve<GstReturnData>('accounting.gst.returns', date)
        .data.b2cLargeAboveMinor,
    );
  }

  private async load(
    tenant: TenantContext,
    gstin: string,
    q: Omit<GstReportDto, 'limit' | 'offset'>,
  ) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const reversedBy = (upTo: string) =>
        sql`EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = ${acVoucher.id} AND r.voucher_date <= ${upTo}::date)`;
      const dated = and(
        gte(acVoucher.voucherDate, q.from),
        lte(acVoucher.voucherDate, q.to),
      );
      // A document cancelled by the end of the period drops out. One from an earlier period, cancelled in
      // this one, stays filed there and is taken off here.
      const period = and(dated, sql`NOT ${reversedBy(q.to)}`);
      const cancelledNow = sql`EXISTS (SELECT 1 FROM ac_vouchers r WHERE r.reversal_of_id = ${acVoucher.id} AND r.voucher_date BETWEEN ${q.from}::date AND ${q.to}::date)`;
      const earlier = and(
        sql`${acVoucher.voucherDate} < ${q.from}::date`,
        cancelledNow,
      );
      const scoped = <T extends { branchId: string | null }>(rows: T[]) =>
        rows.filter((r) => inScope(scope, r.branchId));
      const found = scoped(
        await db
          .select({
            doc: acTaxDocument,
            branchId: acVoucher.branchId,
            party: acParty.name,
            earlier: sql<boolean>`${acVoucher.voucherDate} < ${q.from}::date`,
          })
          .from(acTaxDocument)
          .innerJoin(acVoucher, eq(acVoucher.id, acTaxDocument.voucherId))
          .leftJoin(acParty, eq(acParty.id, acTaxDocument.partyId))
          .where(or(period, earlier))
          .orderBy(asc(acTaxDocument.documentDate), asc(acVoucher.number)),
      );
      const gstins = [
        ...new Set(found.map((h) => h.doc.sellerGstin ?? '')),
      ].sort();
      // A company with no registration still has registers: the documents with none.
      const mine = found.filter((h) => (h.doc.sellerGstin ?? '') === gstin);
      const ids = mine.map((h) => h.doc.voucherId);
      const originals = mine.flatMap((h) =>
        h.doc.originalVoucherId ? [h.doc.originalVoucherId] : [],
      );
      const items = ids.length
        ? await db
            .select()
            .from(acTaxDocumentItem)
            .where(inArray(acTaxDocumentItem.voucherId, [...ids, ...originals]))
            .orderBy(asc(acTaxDocumentItem.itemNo))
        : [];
      const lines = ids.length
        ? await db
            .select()
            .from(acTaxLine)
            .where(inArray(acTaxLine.voucherId, ids))
        : [];
      const originalDates = new Map(
        originals.length
          ? (
              await db
                .select()
                .from(acTaxDocument)
                .where(inArray(acTaxDocument.voucherId, originals))
            ).map((o) => [o.voucherId, o.documentDate])
          : [],
      );
      const itemsOf = groupBy(items, (i) => i.voucherId);
      const linesOf = groupBy(lines, (l) => `${l.voucherId}:${l.itemNo}`);
      const originalOf = (id: string | null) => {
        const date = id ? originalDates.get(id) : undefined;
        if (!id || !date) return undefined;
        const valueMinor = (itemsOf.get(id) ?? []).reduce(
          (sum, i) => sum + i.taxableMinor + i.taxMinor,
          0n,
        );
        return { valueMinor, date };
      };
      const [{ n: excluded }] = await db
        .select({ n: sql<number>`count(DISTINCT ${acVoucher.id})::int` })
        .from(acVoucher)
        .innerJoin(acTaxLine, eq(acTaxLine.voucherId, acVoucher.id))
        .leftJoin(acTaxDocument, eq(acTaxDocument.voucherId, acVoucher.id))
        .where(and(period, sql`${acTaxDocument.voucherId} IS NULL`));
      const documents: ReturnDocument[] = mine.map((h) => {
        const { doc, party } = h;
        const rules = GST_RETURN_RULES.resolve<GstReturnData>(
          'accounting.gst.returns',
          doc.documentDate,
        ).data;
        return {
          documentNo: doc.documentNo ?? '',
          kind: doc.kind as ReturnDocument['kind'],
          date: doc.documentDate,
          partyName: party ?? '',
          buyerGstin: doc.buyerGstin,
          placeOfSupply: doc.placeOfSupply,
          category: doc.supplyCategory,
          reverseCharge: doc.reverseCharge,
          original: originalOf(doc.originalVoucherId),
          cancelled: h.earlier,
          items: (itemsOf.get(doc.voucherId) ?? []).map((i) => {
            const own = linesOf.get(`${doc.voucherId}:${i.itemNo}`) ?? [];
            const tax: Record<TaxHead, bigint> = {
              igst: 0n,
              cgst: 0n,
              sgst: 0n,
              cess: 0n,
            };
            for (const l of own) {
              const head = rules.heads[l.component.toLowerCase()];
              if (head) tax[head] += l.amountMinor;
            }
            return {
              hsnCode: i.hsnCode,
              unitCode: i.unitCode,
              quantity: i.quantity,
              rateBp: i.rateBp,
              rateClass: i.rateClass,
              taxableMinor: i.taxableMinor,
              interState:
                own.some((l) => l.supply === 'between') ||
                (own.length === 0 &&
                  gstin !== '' &&
                  doc.placeOfSupply !== null &&
                  !gstin.startsWith(doc.placeOfSupply)),
              tax,
              blocked: own
                .filter((l) => l.recoverable === 'blocked')
                .reduce((s, l) => s + l.amountMinor, 0n),
            };
          }),
        };
      });
      const signs = new Map(
        mine.map((h) => [
          h.doc.voucherId,
          {
            sign:
              (h.doc.kind.endsWith('_return') ? -1n : 1n) *
              (h.earlier ? -1n : 1n),
            reverseCharge: h.doc.reverseCharge,
            date: h.doc.documentDate,
          },
        ]),
      );
      const owedLedgers = new Map(
        (
          await db
            .select()
            .from(acTaxLedgerMap)
            .where(eq(acTaxLedgerMap.treatment, 'payable'))
        ).map((m) => [`${m.direction}:${m.component}`, m.ledgerId]),
      );
      const movements = lines.flatMap((l) => {
        const doc = signs.get(l.voucherId)!;
        const rules = GST_RETURN_RULES.resolve<GstReturnData>(
          'accounting.gst.returns',
          doc.date,
        ).data;
        const line = {
          head: rules.heads[l.component.toLowerCase()],
          ledgerId: l.ledgerId,
          direction: l.direction,
          recoverable: l.recoverable,
          reverseCharge: doc.reverseCharge,
          minor: l.amountMinor * doc.sign,
        };
        if (!doc.reverseCharge || l.direction !== 'input') return [line];
        // The buyer owes this tax as well as claiming it: only the input side is stored as a tax line.
        const ledgerId =
          owedLedgers.get(`reverse:${l.component}`) ??
          owedLedgers.get(`output:${l.component}`);
        if (!ledgerId)
          throw new ConflictException(
            `No payable ledger is mapped for tax component "${l.component}"`,
          );
        return [
          line,
          { ...line, ledgerId, direction: 'output', recoverable: 'none' },
        ];
      });

      return {
        documents,
        movements,
        excluded,
        gstins,
        code: mine[0]?.doc.currency ?? 'INR',
      };
    });
  }
}
