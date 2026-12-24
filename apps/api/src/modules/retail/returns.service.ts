import { Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { StockService } from '../inventory';
import { retailReturn, retailReturnLine } from './entities/retail';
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

/** Posted returns, to list and read. They are never changed. */
@Injectable()
export class ReturnsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly stock: StockService,
  ) {}

  list(tenant: TenantContext, kind: 'sale' | 'purchase', q: ListQueryDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const page = await listAndCount(db, retailReturn, q, LIST, [
        eq(retailReturn.kind, kind),
      ]);
      return { ...page, rows: page.rows.map(returnToApi) };
    });
  }

  get(tenant: TenantContext, kind: 'sale' | 'purchase', id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .select()
        .from(retailReturn)
        .where(eq(retailReturn.id, id));
      assertFound(row?.kind === kind ? row : undefined, 'Return');
      const lines = await db
        .select()
        .from(retailReturnLine)
        .where(eq(retailReturnLine.returnId, id))
        .orderBy(asc(retailReturnLine.lineNo));
      const facts = await this.stock.itemFacts(
        db,
        lines.map((l) => l.itemId),
      );
      return {
        ...returnToApi(row),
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
  }
}
