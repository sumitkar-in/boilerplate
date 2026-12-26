import { BadRequestException, Injectable } from '@nestjs/common';
import { asc, eq, inArray } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { allocate, currency, money } from '../../core/money';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { CostTemplateDto } from './dto/budget.dto';
import { acCostTemplate } from './entities/budget';
import { acCostCentre } from './entities/cost-centre';
import { acSettings } from './entities/voucher';

const WHOLE_BP = 10_000;

/** Named percentage splits over cost centres, applied exactly to an amount. */
@Injectable()
export class CostTemplatesService {
  constructor(private readonly tenantDb: TenantDbService) {}

  list(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(acCostTemplate).orderBy(asc(acCostTemplate.name)),
    );
  }

  create(tenant: TenantContext, dto: CostTemplateDto) {
    const ids = dto.shares.map((s) => s.costCentreId);
    if (new Set(ids).size !== ids.length)
      throw new BadRequestException('A cost centre appears twice');
    if (dto.shares.reduce((sum, s) => sum + s.bp, 0) !== WHOLE_BP)
      throw new BadRequestException('The shares must add to 100 percent');
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const found = await db
        .select({ id: acCostCentre.id })
        .from(acCostCentre)
        .where(inArray(acCostCentre.id, ids));
      if (found.length !== ids.length)
        throw new BadRequestException('Unknown cost centre');
      const [row] = await db
        .insert(acCostTemplate)
        .values({ name: dto.name, shares: dto.shares })
        .returning();
      return row;
    });
  }

  async remove(tenant: TenantContext, id: string) {
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.delete(acCostTemplate).where(eq(acCostTemplate.id, id)),
    );
  }

  /** The parts add up to the amount to the last unit. */
  async split(tenant: TenantContext, id: string, amountMinor: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .select()
        .from(acCostTemplate)
        .where(eq(acCostTemplate.id, id));
      const template = assertFound(row, 'Split template');
      const [settings] = await db
        .select({ currency: acSettings.baseCurrency })
        .from(acSettings);
      const parts = allocate(
        money(amountMinor, currency(settings.currency!)),
        template.shares.map((s) => BigInt(s.bp)),
      );
      return template.shares.map((s, i) => ({
        costCentreId: s.costCentreId,
        minor: parts[i].minor.toString(),
      }));
    });
  }
}
