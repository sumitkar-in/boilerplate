import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { count, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantCrudService } from '../../core/common/crud/tenant-crud.service';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { NumberingService } from '../../core/numbering';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { CreateCategoryDto } from './dto/create-category.dto';
import type { UpdateCategoryDto } from './dto/update-category.dto';
import { ivCategory } from './entities/category';
import { ivItem } from './entities/item';
import { nextCode } from './next-code';

/** Refuses a parent that is missing, or that sits below the category itself. Locks the tree against a race. */
async function assertParent(tx: NodePgDatabase, parentId: string, id?: string) {
  const rows = await tx
    .select({ id: ivCategory.id, parentId: ivCategory.parentId })
    .from(ivCategory)
    .for('update');
  const parents = new Map(rows.map((r) => [r.id, r.parentId]));
  if (!parents.has(parentId))
    throw new BadRequestException('Parent category does not exist');
  for (let at: string | null = parentId; at; at = parents.get(at) ?? null)
    if (at === id)
      throw new BadRequestException('A category cannot sit under itself');
}

@Injectable()
export class CategoriesService extends TenantCrudService<typeof ivCategory> {
  constructor(
    tenantDb: TenantDbService,
    private readonly numbering: NumberingService,
  ) {
    super(tenantDb, ivCategory, 'Category', {
      fields: {
        code: ivCategory.code,
        name: ivCategory.name,
        parentId: ivCategory.parentId,
        isActive: ivCategory.isActive,
        createdAt: ivCategory.createdAt,
      },
      searchFields: ['code', 'name'],
      defaultSort: { field: 'name', direction: 'asc' },
    });
  }

  /** Each row carries how many items and child categories it has. */
  override async findAll(tenant: TenantContext, query: ListQueryDto = {}) {
    const page = await super.findAll(tenant, query);
    const rows = page.rows as Array<typeof ivCategory.$inferSelect>;
    const ids = rows.map((r) => r.id);
    if (ids.length === 0) return page;
    const [items, children] = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => [
        await db
          .select({ id: ivItem.categoryId, n: count() })
          .from(ivItem)
          .where(inArray(ivItem.categoryId, ids))
          .groupBy(ivItem.categoryId),
        await db
          .select({ id: ivCategory.parentId, n: count() })
          .from(ivCategory)
          .where(inArray(ivCategory.parentId, ids))
          .groupBy(ivCategory.parentId),
      ],
    );
    const of = (list: Array<{ id: string | null; n: number }>, id: string) =>
      list.find((x) => x.id === id)?.n ?? 0;
    return {
      ...page,
      rows: rows.map((r) => ({
        ...r,
        itemCount: of(items, r.id),
        childCount: of(children, r.id),
      })),
    };
  }

  override async createFromDto(tenant: TenantContext, dto: CreateCategoryDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        if (dto.parentId) await assertParent(tx, dto.parentId);
        const code =
          dto.code ??
          (await nextCode(
            tx,
            this.numbering,
            'category',
            ivCategory,
            ivCategory.code,
          ));
        const [row] = await tx
          .insert(ivCategory)
          .values({ ...dto, code })
          .returning();
        return row;
      }),
    );
  }

  override async updateFromDto(
    tenant: TenantContext,
    id: string,
    dto: UpdateCategoryDto,
  ) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        if (dto.parentId) await assertParent(tx, dto.parentId, id);
        const [row] = await tx
          .update(ivCategory)
          .set({ ...dto, updatedAt: new Date() })
          .where(eq(ivCategory.id, id))
          .returning();
        return assertFound(row, 'Category');
      }),
    );
  }

  override async remove(tenant: TenantContext, id: string) {
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [item] = await db
        .select({ id: ivItem.id })
        .from(ivItem)
        .where(eq(ivItem.categoryId, id))
        .limit(1);
      const [child] = await db
        .select({ id: ivCategory.id })
        .from(ivCategory)
        .where(eq(ivCategory.parentId, id))
        .limit(1);
      if (item || child)
        throw new ConflictException(
          'The category has items or sub-categories: deactivate it instead',
        );
    });
    return super.remove(tenant, id);
  }
}
