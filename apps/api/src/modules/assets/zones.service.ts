import { BadRequestException, Injectable } from '@nestjs/common';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchesService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { CreateZoneDto, UpdateZoneDto } from './dto/zones.dto';
import { assetsZone } from './entities/zone';

@Injectable()
export class ZonesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly branches: BranchesService,
  ) {}

  findAll(tenant: TenantContext, branchId?: string) {
    return this.tenantDb.withTenantDb(tenant, (db) => {
      const conds = [isNull(assetsZone.deletedAt)];
      if (branchId) conds.push(eq(assetsZone.branchId, branchId));
      return db
        .select()
        .from(assetsZone)
        .where(and(...conds))
        .orderBy(asc(assetsZone.name));
    });
  }

  async findOne(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(assetsZone)
        .where(and(eq(assetsZone.id, id), isNull(assetsZone.deletedAt))),
    );
    return assertFound(row, 'Zone');
  }

  create(tenant: TenantContext, dto: CreateZoneDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.branches.assertUsable(db, [dto.branchId]);
      if (dto.parentId) {
        const [parent] = await db
          .select({ id: assetsZone.id, branchId: assetsZone.branchId })
          .from(assetsZone)
          .where(
            and(eq(assetsZone.id, dto.parentId), isNull(assetsZone.deletedAt)),
          );
        const found = assertFound(parent, 'Parent zone');
        if (found.branchId !== dto.branchId) {
          throw new BadRequestException(
            'Parent zone must belong to the same branch',
          );
        }
      }
      const [row] = await db
        .insert(assetsZone)
        .values({
          branchId: dto.branchId,
          parentId: dto.parentId ?? null,
          zoneType: dto.zoneType,
          code: dto.code.trim().toUpperCase(),
          name: dto.name.trim(),
          isActive: dto.isActive ?? true,
        })
        .returning();
      return row;
    });
  }

  async update(tenant: TenantContext, id: string, dto: UpdateZoneDto) {
    const current = await this.findOne(tenant, id);
    const branchId = dto.branchId ?? current.branchId;
    if (dto.parentId && dto.parentId === id) {
      throw new BadRequestException('A zone cannot be its own parent');
    }
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      if (dto.branchId) await this.branches.assertUsable(db, [dto.branchId]);
      if (dto.parentId) {
        const [parent] = await db
          .select({ id: assetsZone.id, branchId: assetsZone.branchId })
          .from(assetsZone)
          .where(
            and(eq(assetsZone.id, dto.parentId), isNull(assetsZone.deletedAt)),
          );
        const found = assertFound(parent, 'Parent zone');
        if (found.branchId !== branchId) {
          throw new BadRequestException(
            'Parent zone must belong to the same branch',
          );
        }
      }
      const [row] = await db
        .update(assetsZone)
        .set({
          branchId,
          ...(dto.parentId !== undefined ? { parentId: dto.parentId } : {}),
          ...(dto.zoneType ? { zoneType: dto.zoneType } : {}),
          ...(dto.code ? { code: dto.code.trim().toUpperCase() } : {}),
          ...(dto.name ? { name: dto.name.trim() } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          updatedAt: new Date(),
        })
        .where(eq(assetsZone.id, id))
        .returning();
      return row;
    });
  }

  async remove(tenant: TenantContext, id: string) {
    await this.findOne(tenant, id);
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(assetsZone)
        .set({ deletedAt: new Date(), isActive: false, updatedAt: new Date() })
        .where(eq(assetsZone.id, id)),
    );
    return { ok: true };
  }
}
