import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, eq, ne } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantCrudService } from '../../core/common/crud/tenant-crud.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchesService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { CreateWarehouseDto } from './dto/create-warehouse.dto';
import type { UpdateWarehouseDto } from './dto/update-warehouse.dto';
import { ivStockMove } from './entities/stock';
import { ivWarehouse } from './entities/warehouse';

const hasStock = async (db: NodePgDatabase, id: string) => {
  const [move] = await db
    .select({ id: ivStockMove.id })
    .from(ivStockMove)
    .where(eq(ivStockMove.warehouseId, id))
    .limit(1);
  return !!move;
};

/** A branch has one default warehouse: choosing another takes the mark off the old one. */
const clearDefault = (tx: NodePgDatabase, branchId: string, id?: string) =>
  tx
    .update(ivWarehouse)
    .set({ isDefault: false })
    .where(
      and(
        eq(ivWarehouse.branchId, branchId),
        id ? ne(ivWarehouse.id, id) : undefined,
      ),
    );

@Injectable()
export class WarehousesService extends TenantCrudService<typeof ivWarehouse> {
  constructor(
    tenantDb: TenantDbService,
    private readonly branches: BranchesService,
  ) {
    super(tenantDb, ivWarehouse, 'Warehouse', {
      fields: {
        code: ivWarehouse.code,
        name: ivWarehouse.name,
        branchId: ivWarehouse.branchId,
        isTransit: ivWarehouse.isTransit,
        warehouseType: ivWarehouse.warehouseType,
        city: ivWarehouse.city,
        isActive: ivWarehouse.isActive,
        createdAt: ivWarehouse.createdAt,
      },
      searchFields: ['code', 'name', 'city'],
      defaultSort: { field: 'code', direction: 'asc' },
    });
  }

  override async createFromDto(tenant: TenantContext, dto: CreateWarehouseDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await this.branches.assertUsable(tx, [dto.branchId]);
        if (dto.isDefault) await clearDefault(tx, dto.branchId);
        const [row] = await tx.insert(ivWarehouse).values(dto).returning();
        return row;
      }),
    );
  }

  override async updateFromDto(
    tenant: TenantContext,
    id: string,
    dto: UpdateWarehouseDto,
  ) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [current] = await tx
          .select()
          .from(ivWarehouse)
          .where(eq(ivWarehouse.id, id))
          .for('update');
        assertFound(current, 'Warehouse');
        if (current.isTransit)
          throw new BadRequestException('The in-transit warehouse is fixed');
        const branchId = dto.branchId ?? current.branchId!;
        if (branchId !== current.branchId) {
          await this.branches.assertUsable(tx, [branchId]);
          // Past journals carry the old branch, so stock history cannot move with the warehouse.
          if (await hasStock(tx, id))
            throw new ConflictException(
              'The warehouse has stock history, so its branch is fixed',
            );
        }
        if (dto.isDefault) await clearDefault(tx, branchId, id);
        const [row] = await tx
          .update(ivWarehouse)
          .set({ ...dto, updatedAt: new Date() })
          .where(eq(ivWarehouse.id, id))
          .returning();
        return row;
      }),
    );
  }

  override async remove(tenant: TenantContext, id: string) {
    if (await this.tenantDb.withTenantDb(tenant, (db) => hasStock(db, id)))
      throw new ConflictException(
        'The warehouse has stock history: deactivate it instead',
      );
    return super.remove(tenant, id);
  }
}
