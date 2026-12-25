import { Injectable } from '@nestjs/common';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { acLineCostCentre } from './entities/cost-centre';
import { acLedger } from './entities/ledger';
import { acVoucher, acVoucherLine } from './entities/voucher';
import { acTaxLine } from './entities/tax';
import { acVoucherType } from './entities/voucher-type';
import { BranchAccessService } from '../../core/org';
import { scopeCondition } from './branch-scope';
import type { PostResult } from './posting.service';

type VoucherRow = typeof acVoucher.$inferSelect;
type LineRow = typeof acVoucherLine.$inferSelect;

/** Amounts leave the API as strings of minor units (rule M11); bigint never reaches JSON. */
export const voucherToApi = (v: VoucherRow) => ({
  ...v,
  numberValue: v.numberValue.toString(),
  totalMinor: v.totalMinor.toString(),
});
export const lineToApi = (l: LineRow) => ({
  ...l,
  debitMinor: l.debitMinor.toString(),
  creditMinor: l.creditMinor.toString(),
});

/** A posted voucher as the API returns it: lines, the bills it created, and whether this was a replay. */
export const postResultToApi = (r: PostResult) => ({
  ...voucherToApi(r.voucher),
  lines: r.lines.map(lineToApi),
  bills: r.bills.map((b) => ({ ...b, amountMinor: b.amountMinor.toString() })),
  replayed: r.replayed,
});

const LIST_CONFIG: ListQueryConfig = {
  fields: {
    number: acVoucher.number,
    voucherDate: acVoucher.voucherDate,
    voucherTypeId: acVoucher.voucherTypeId,
    seriesId: acVoucher.seriesId,
    currency: acVoucher.currency,
    totalMinor: acVoucher.totalMinor,
    reversalOfId: acVoucher.reversalOfId,
    sourceType: acVoucher.sourceType,
    sourceId: acVoucher.sourceId,
    createdAt: acVoucher.createdAt,
  },
  searchFields: ['number', 'narration'],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

/** Read side of vouchers. Writes go only through PostingService; there is no update or delete. */
@Injectable()
export class VouchersService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
  ) {}

  async findAll(tenant: TenantContext, query: ListQueryDto = {}) {
    const scope = await this.access.scope(tenant);
    const limited = scopeCondition(acVoucher.branchId, scope);
    const page = await this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, acVoucher, query, LIST_CONFIG, limited ? [limited] : []),
    );
    return { ...page, rows: page.rows.map(voucherToApi) };
  }

  /** One voucher with its lines in order. */
  async detail(tenant: TenantContext, id: string) {
    const scope = await this.access.scope(tenant);
    const { voucher, lines, shares, taxLines } =
      await this.tenantDb.withTenantDb(tenant, async (db) => {
        const [row] = await db
          .select()
          .from(acVoucher)
          .where(
            and(
              eq(acVoucher.id, id),
              scopeCondition(acVoucher.branchId, scope),
            ),
          );
        const found = assertFound(row, 'Voucher');
        const rows = await db
          .select()
          .from(acVoucherLine)
          .where(eq(acVoucherLine.voucherId, id))
          .orderBy(asc(acVoucherLine.lineNo));
        const shares = await db
          .select()
          .from(acLineCostCentre)
          .where(eq(acLineCostCentre.voucherId, id));
        const taxLines = await db
          .select()
          .from(acTaxLine)
          .where(eq(acTaxLine.voucherId, id))
          .orderBy(asc(acTaxLine.itemNo), asc(acTaxLine.component));
        return { voucher: found, lines: rows, shares, taxLines };
      });
    return {
      ...voucherToApi(voucher),
      taxLines: taxLines.map((t) => ({
        itemNo: t.itemNo,
        component: t.component,
        label: t.label,
        rateBp: t.rateBp,
        supply: t.supply,
        direction: t.direction,
        baseMinor: t.baseMinor.toString(),
        amountMinor: t.amountMinor.toString(),
      })),
      lines: lines.map((l) => ({
        ...lineToApi(l),
        costCentres: shares
          .filter((s) => s.lineNo === l.lineNo)
          .map((s) => ({
            costCentreId: s.costCentreId,
            minor: s.amountMinor.toString(),
          })),
      })),
    };
  }

  /** A voucher with its lines and the ledger and voucher type names, for printing. */
  async printData(tenant: TenantContext, id: string) {
    const v = await this.detail(tenant, id);
    const names = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const ledgers = await db
        .select({ id: acLedger.id, code: acLedger.code, name: acLedger.name })
        .from(acLedger)
        .where(
          inArray(acLedger.id, [...new Set(v.lines.map((l) => l.ledgerId))]),
        );
      const [type] = await db
        .select({ name: acVoucherType.name })
        .from(acVoucherType)
        .where(eq(acVoucherType.id, v.voucherTypeId));
      return {
        ledgers: new Map(ledgers.map((l) => [l.id, l])),
        typeName: type?.name ?? '',
      };
    });
    return {
      branchId: v.branchId,
      number: v.number,
      voucherDate: v.voucherDate,
      typeName: names.typeName,
      narration: v.narration,
      currency: v.currency,
      totalMinor: v.totalMinor,
      isReversal: !!v.reversalOfId,
      taxLines: v.taxLines,
      lines: v.lines.map((l) => ({
        ledgerCode: names.ledgers.get(l.ledgerId)?.code ?? '',
        ledgerName: names.ledgers.get(l.ledgerId)?.name ?? '',
        narration: l.narration,
        debitMinor: l.debitMinor,
        creditMinor: l.creditMinor,
      })),
    };
  }
}
