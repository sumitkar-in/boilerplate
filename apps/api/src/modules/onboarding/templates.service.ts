import { Injectable } from '@nestjs/common';
import { asc, desc, eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { TemplateDto } from './dto/onboarding.dto';
import { onbTemplate, onbTemplateTask } from './entities/onboarding';

/** The checklists an onboarding starts from. */
@Injectable()
export class TemplatesService {
  constructor(private readonly tenantDb: TenantDbService) {}

  list(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const templates = await db
        .select()
        .from(onbTemplate)
        .orderBy(desc(onbTemplate.createdAt));
      const steps = templates.length
        ? await db
            .select()
            .from(onbTemplateTask)
            .where(
              inArray(
                onbTemplateTask.templateId,
                templates.map((t) => t.id),
              ),
            )
            .orderBy(asc(onbTemplateTask.sortOrder))
        : [];
      return {
        rows: templates.map((t) => ({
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
