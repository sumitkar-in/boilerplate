import { BadRequestException, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { AuditLogService } from '../../core/common/audit-log.service';
import { TenantCrudService } from '../../core/common/crud/tenant-crud.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { AccountNature } from '@boilerplate/contracts';
import { DEFAULT_COST_CENTRE_NATURES } from './domain/cost-centre';
import { wouldCreateCycle } from './domain/group-tree';
import type { UpdateCostCentreDto } from './dto/update-cost-centre.dto';
import { acCostCentre } from './entities/cost-centre';
import { acSettings } from './entities/voucher';

@Injectable()
export class CostCentresService extends TenantCrudService<typeof acCostCentre> {
  constructor(
    tenantDb: TenantDbService,
    private readonly audit: AuditLogService,
  ) {
    super(tenantDb, acCostCentre, 'Cost Centre', {
      fields: {
        code: acCostCentre.code,
        name: acCostCentre.name,
        parentId: acCostCentre.parentId,
        isActive: acCostCentre.isActive,
        createdAt: acCostCentre.createdAt,
      },
      searchFields: ['code', 'name'],
      defaultSort: { field: 'code', direction: 'asc' },
    });
  }

  /** Every centre's id and code, for naming parents by code in CSV. */
  codes(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: acCostCentre.id, code: acCostCentre.code })
        .from(acCostCentre),
    );
  }

  async update(tenant: TenantContext, id: string, dto: UpdateCostCentreDto) {
    if (dto.parentId) {
      const all = await this.tenantDb.withTenantDb(tenant, (db) =>
        db
          .select({ id: acCostCentre.id, parentId: acCostCentre.parentId })
          .from(acCostCentre),
      );
      const parentOf = new Map(all.map((c) => [c.id, c.parentId]));
      if (wouldCreateCycle(id, dto.parentId, parentOf)) {
        throw new BadRequestException(
          'A cost centre cannot sit beneath itself',
        );
      }
    }
    return this.updateFromDto(tenant, id, dto);
  }

  async settings(tenant: TenantContext) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select({ natures: acSettings.costCentreNatures }).from(acSettings),
    );
    return {
      natures: row?.natures ?? [...DEFAULT_COST_CENTRE_NATURES],
      isDefault: !row?.natures,
    };
  }

  async setNatures(tenant: TenantContext, natures: AccountNature[] | null) {
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(acSettings)
        .set({ costCentreNatures: natures })
        .where(eq(acSettings.id, true)),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.settings.cost-centre-natures',
      metadata: { natures },
    });
    return this.settings(tenant);
  }
}
