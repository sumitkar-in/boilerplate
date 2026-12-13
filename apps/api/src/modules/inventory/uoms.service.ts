import { ConflictException, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantCrudService } from '../../core/common/crud/tenant-crud.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { UpdateUomDto } from './dto/update-uom.dto';
import { ivItem } from './entities/item';
import { ivUom } from './entities/uom';

async function inUse(db: NodePgDatabase, id: string) {
  const [item] = await db
    .select({ id: ivItem.id })
    .from(ivItem)
    .where(eq(ivItem.baseUomId, id))
    .limit(1);
  return !!item;
}

@Injectable()
export class UomsService extends TenantCrudService<typeof ivUom> {
  constructor(tenantDb: TenantDbService) {
    super(tenantDb, ivUom, 'Unit', {
      fields: {
        code: ivUom.code,
        name: ivUom.name,
        uqc: ivUom.uqc,
        qtyScale: ivUom.qtyScale,
        isActive: ivUom.isActive,
        createdAt: ivUom.createdAt,
      },
      searchFields: ['code', 'name', 'uqc'],
      defaultSort: { field: 'code', direction: 'asc' },
    });
  }

  /** The decimal places of a unit in use are fixed: stored quantities are scaled by them. */
  override async updateFromDto(
    tenant: TenantContext,
    id: string,
    dto: UpdateUomDto,
  ) {
    if (dto.qtyScale !== undefined) {
      await this.tenantDb.withTenantDb(tenant, async (db) => {
        const [row] = await db.select().from(ivUom).where(eq(ivUom.id, id));
        assertFound(row, 'Unit');
        if (row.qtyScale !== dto.qtyScale && (await inUse(db, id)))
          throw new ConflictException(
            'Items use this unit, so its decimal places cannot change',
          );
      });
    }
    return super.updateFromDto(tenant, id, dto);
  }

  override async remove(tenant: TenantContext, id: string) {
    if (await this.tenantDb.withTenantDb(tenant, (db) => inUse(db, id)))
      throw new ConflictException('Items use this unit: deactivate it instead');
    return super.remove(tenant, id);
  }
}
