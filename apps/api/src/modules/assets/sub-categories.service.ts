import { Injectable } from '@nestjs/common';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type {
  CreateSubCategoryDto,
  UpdateSubCategoryDto,
} from './dto/sub-categories.dto';
import { assetsCategory } from './entities/category';
import { assetsSubCategory } from './entities/sub-category';

@Injectable()
export class SubCategoriesService {
  constructor(private readonly tenantDb: TenantDbService) {}

  findAll(tenant: TenantContext, categoryId?: string) {
    return this.tenantDb.withTenantDb(tenant, (db) => {
      const conds = [isNull(assetsSubCategory.deletedAt)];
      if (categoryId) conds.push(eq(assetsSubCategory.categoryId, categoryId));
      return db
        .select()
        .from(assetsSubCategory)
        .where(and(...conds))
        .orderBy(asc(assetsSubCategory.name));
    });
  }

  async findOne(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(assetsSubCategory)
        .where(
          and(
            eq(assetsSubCategory.id, id),
            isNull(assetsSubCategory.deletedAt),
          ),
        ),
    );
    return assertFound(row, 'Sub-category');
  }

  create(tenant: TenantContext, dto: CreateSubCategoryDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [cat] = await db
        .select({ id: assetsCategory.id })
        .from(assetsCategory)
        .where(eq(assetsCategory.id, dto.categoryId));
      assertFound(cat, 'Category');
      const [row] = await db
        .insert(assetsSubCategory)
        .values({
          categoryId: dto.categoryId,
          code: dto.code.trim().toUpperCase(),
          name: dto.name.trim(),
          isActive: dto.isActive ?? true,
        })
        .returning();
      return row;
    });
  }

  async update(tenant: TenantContext, id: string, dto: UpdateSubCategoryDto) {
    await this.findOne(tenant, id);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      if (dto.categoryId) {
        const [cat] = await db
          .select({ id: assetsCategory.id })
          .from(assetsCategory)
          .where(eq(assetsCategory.id, dto.categoryId));
        assertFound(cat, 'Category');
      }
      const [row] = await db
        .update(assetsSubCategory)
        .set({
          ...(dto.categoryId ? { categoryId: dto.categoryId } : {}),
          ...(dto.code ? { code: dto.code.trim().toUpperCase() } : {}),
          ...(dto.name ? { name: dto.name.trim() } : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          updatedAt: new Date(),
        })
        .where(eq(assetsSubCategory.id, id))
        .returning();
      return row;
    });
  }

  async remove(tenant: TenantContext, id: string) {
    await this.findOne(tenant, id);
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(assetsSubCategory)
        .set({ deletedAt: new Date(), isActive: false, updatedAt: new Date() })
        .where(eq(assetsSubCategory.id, id)),
    );
    return { ok: true };
  }
}
