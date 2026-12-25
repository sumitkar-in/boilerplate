import { Injectable } from '@nestjs/common';
import { asc, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { TemplateDto } from './dto/onboarding.dto';
import { onbTemplate, onbTemplateTask } from './entities/onboarding';

const listConfig: ListQueryConfig = {
  fields: { name: onbTemplate.name, createdAt: onbTemplate.createdAt },
  searchFields: ['name'],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

/** The checklists an onboarding starts from. */
@Injectable()
export class TemplatesService {
  constructor(private readonly tenantDb: TenantDbService) {}

  list(tenant: TenantContext, query: ListQueryDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const page = await listAndCount(db, onbTemplate, query, listConfig);
      const steps = page.rows.length
        ? await db
            .select()
            .from(onbTemplateTask)
            .where(
              inArray(
                onbTemplateTask.templateId,
                page.rows.map((t) => t.id),
              ),
            )
            .orderBy(asc(onbTemplateTask.sortOrder))
        : [];
      return {
        ...page,
        rows: page.rows.map((t) => ({
          ...t,
          tasks: steps.filter((s) => s.templateId === t.id),
        })),
      };
    });
  }

  /** Creates a checklist, or replaces one. Journeys already started keep their own copies. */
  save(tenant: TenantContext, dto: TemplateDto, id?: string) {
    const values = { name: dto.name, description: dto.description ?? '' };
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [row] = id
          ? await tx
              .update(onbTemplate)
              .set(values)
              .where(eq(onbTemplate.id, id))
              .returning()
          : await tx.insert(onbTemplate).values(values).returning();
        assertFound(row, 'Checklist');
        await this.replaceSteps(tx, row.id, dto);
        return row;
      }),
    );
  }

  private async replaceSteps(
    tx: NodePgDatabase,
    templateId: string,
    dto: TemplateDto,
  ) {
    await tx
      .delete(onbTemplateTask)
      .where(eq(onbTemplateTask.templateId, templateId));
    if (dto.tasks.length)
      await tx
        .insert(onbTemplateTask)
        .values(
          dto.tasks.map((t, sortOrder) => ({ ...t, templateId, sortOrder })),
        );
  }

  async remove(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.delete(onbTemplate).where(eq(onbTemplate.id, id)).returning(),
    );
    assertFound(row, 'Checklist');
    return { id };
  }
}
