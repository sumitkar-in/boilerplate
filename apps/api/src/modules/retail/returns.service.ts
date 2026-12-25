import type { BranchListQueryDto } from './dto/list.dto';
import { Injectable } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { BranchAccessService, type BranchScope } from '../../core/org';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { TaxDocumentsService, TaxService } from '../accounting';
import { StockService } from '../inventory';
import { inBranches } from './branch';
import {
  retailBill,
  retailPaymentMode,
  retailPurchase,
  retailReturn,
  retailReturnLine,
  retailReturnPayment,
} from './entities/retail';
import { returnToApi } from './return-store';

const LIST: ListQueryConfig = {
  fields: {
    number: retailReturn.number,
    sourceNumber: retailReturn.sourceNumber,
    returnDate: retailReturn.returnDate,
    totalMinor: retailReturn.totalMinor,
    createdAt: retailReturn.createdAt,
  },
  searchFields: ['number', 'sourceNumber'],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

/** A return takes the branch of the bill or purchase it sends back. */
function ofBranches(
  db: NodePgDatabase,
  kind: 'sale' | 'purchase',
  scope: BranchScope,
) {
  const source = kind === 'sale' ? retailBill : retailPurchase;
  return inBranches(source.branchId, scope).map((condition) =>
    inArray(
      retailReturn.sourceId,
      db.select({ id: source.id }).from(source).where(condition),
    ),
  );
}

/** Posted returns, to list and read. They are never changed. */
@Injectable()
export class ReturnsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly stock: StockService,
    private readonly taxes: TaxService,
    private readonly documents: TaxDocumentsService,
    private readonly access: BranchAccessService,
  ) {}

  async list(
    tenant: TenantContext,
    kind: 'sale' | 'purchase',
    q: BranchListQueryDto,
  ) {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const page = await listAndCount(db, retailReturn, q, LIST, [
        eq(retailReturn.kind, kind),
        ...ofBranches(db, kind, scope),
        ...(q.branchId ? ofBranches(db, kind, [q.branchId]) : []),
      ]);
      // A return has no branch of its own: it is its bill's or purchase's.
      const source = kind === 'sale' ? retailBill : retailPurchase;
      const ids = page.rows.map((r) => r.sourceId);
      const found = ids.length
        ? await db
            .select({ id: source.id, branchId: source.branchId })
            .from(source)
            .where(inArray(source.id, ids))
        : [];
      const branch = new Map(found.map((f) => [f.id, f.branchId]));
      return {
        ...page,
        rows: page.rows.map((r) => ({
          ...returnToApi(r),
          branchId: branch.get(r.sourceId) ?? null,
        })),
      };
    });
  }

  async get(tenant: TenantContext, kind: 'sale' | 'purchase', id: string) {
    const scope = await this.access.scope(tenant);
    const found = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .select()
        .from(retailReturn)
        .where(
          and(
            eq(retailReturn.id, id),
            eq(retailReturn.kind, kind),
            ...ofBranches(db, kind, scope),
          ),
        );
      assertFound(row, 'Return');
      const lines = await db
        .select()
        .from(retailReturnLine)
        .where(eq(retailReturnLine.returnId, id))
        .orderBy(asc(retailReturnLine.lineNo));
      const refunds = await db
        .select({
          name: retailPaymentMode.name,
          amountMinor: retailReturnPayment.amountMinor,
        })
        .from(retailReturnPayment)
        .innerJoin(
          retailPaymentMode,
          eq(retailPaymentMode.id, retailReturnPayment.modeId),
        )
        .where(eq(retailReturnPayment.returnId, id));
      const facts = await this.stock.itemFacts(
        db,
        lines.map((l) => l.itemId),
      );
      const source = kind === 'sale' ? retailBill : retailPurchase;
      const [from] = await db
        .select({ branchId: source.branchId })
        .from(source)
        .where(eq(source.id, row.sourceId));
      return {
        ...returnToApi(row),
        branchId: from?.branchId ?? null,
        refunds: refunds.map((r) => ({
          name: r.name,
          amountMinor: r.amountMinor.toString(),
        })),
        lines: lines.map((l) => ({
          lineNo: l.lineNo,
          sku: facts.get(l.itemId)?.sku ?? '',
          item: facts.get(l.itemId)?.name ?? '',
          quantity: l.quantity,
          netMinor: l.netMinor.toString(),
          taxMinor: l.taxMinor.toString(),
        })),
      };
    });
    const { document, original } = found.voucherId
      ? await this.documents.of(tenant, found.voucherId)
      : { document: undefined, original: undefined };
    return {
      ...found,
      sourceDate: original?.documentDate,
      sellerGstin: document?.sellerGstin,
      partyGstin: document?.buyerGstin,
      taxLines: found.voucherId
        ? await this.taxes.linesOf(tenant, found.voucherId)
        : [],
    };
  }
}
