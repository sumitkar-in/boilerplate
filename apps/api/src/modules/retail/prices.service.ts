import { BranchAccessService, BranchesService } from '../../core/org';
import { assertVisible } from './branch';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { BadRequestException, Injectable } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountingSettingsService, PartyExtrasService } from '../accounting';
import { pickPrice } from './domain/customer';
import type { CreatePriceDto } from './dto/customer.dto';
import { retailPrice } from './entities/customer';

const toApi = (r: typeof retailPrice.$inferSelect) => ({
  ...r,
  priceMinor: r.priceMinor.toString(),
});

/** Special prices: what a customer or a customer group pays for an item from a date. */
@Injectable()
export class PricesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly accounting: AccountingSettingsService,
    private readonly extras: PartyExtrasService,
    private readonly access: BranchAccessService,
    private readonly branches: BranchesService,
  ) {}

  list(tenant: TenantContext, q: ListQueryDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const page = await listAndCount(db, retailPrice, q, {
        fields: {
          itemId: retailPrice.itemId,
          validFrom: retailPrice.validFrom,
          createdAt: retailPrice.createdAt,
        },
        searchFields: [],
        defaultSort: { field: 'createdAt', direction: 'desc' },
      });
      return { ...page, rows: page.rows.map(toApi) };
    });
  }

  async create(tenant: TenantContext, dto: CreatePriceDto) {
    if (dto.partyId && dto.groupId)
      throw new BadRequestException('Choose a customer or a group, not both');
    if (!dto.partyId && !dto.groupId && !dto.branchId)
      throw new BadRequestException('Choose a customer, a group or a branch');
    if (dto.branchId) {
      await this.access.assertCanPost(tenant, dto.branchId);
      await this.branches.findOne(tenant, dto.branchId);
    }
    const { baseCurrency } = await this.accounting.get(tenant);
    if (!baseCurrency)
      throw new BadRequestException(
        'Set the base currency in the accounting settings first',
      );
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .insert(retailPrice)
        .values({
          ...dto,
          priceMinor: BigInt(dto.priceMinor),
          currency: baseCurrency,
        })
        .returning();
      return toApi(row);
    });
  }

  remove(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .delete(retailPrice)
        .where(eq(retailPrice.id, id))
        .returning({ id: retailPrice.id });
      return assertFound(row, 'Price');
    });
  }

  /** The special price of each asked item on this date; items without one are left out. */
  async effective(
    tenant: TenantContext,
    who: { partyId?: string; branchId?: string },
    itemIds: string[],
    date: string,
  ) {
    if (who.branchId) {
      const scope = await this.access.scope(tenant);
      assertVisible(scope, who.branchId, 'Branch');
    }
    return this.tenantDb.withTenantDb(tenant, (db) =>
      this.pricesWithin(db, who, itemIds, date),
    );
  }

  async pricesWithin(
    db: NodePgDatabase,
    who: { partyId?: string; branchId?: string },
    itemIds: string[],
    date: string,
  ) {
    const groupId = who.partyId
      ? await this.extras.groupOf(db, who.partyId)
      : null;
    const rows = await db
      .select()
      .from(retailPrice)
      .where(inArray(retailPrice.itemId, itemIds));
    const prices: Record<string, string> = {};
    for (const itemId of itemIds) {
      const price = pickPrice(
        rows.filter((r) => r.itemId === itemId),
        { partyId: who.partyId, groupId, branchId: who.branchId },
        date,
      );
      if (price !== null) prices[itemId] = price.toString();
    }
    return { prices };
  }
}
