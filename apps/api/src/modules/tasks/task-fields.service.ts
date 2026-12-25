import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, notInArray, sql } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type {
  CreateTaskCustomFieldDto,
  UpdateTaskCustomFieldDto,
} from './dto/custom-field.dto';
import { taskCustomField } from './entities/task-custom-field';
import { task } from './entities/task';
import { hiddenProjectIds, requireProject } from './task-lookups';

function slugify(label: string): string {
  return (
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'field'
  );
}

function cleanOptions(type: string, options: string[] | undefined): string[] {
  if (type !== 'select') return [];
  const cleaned = Array.from(
    new Set((options ?? []).map((o) => o.trim()).filter(Boolean)),
  );
  if (!cleaned.length)
    throw new BadRequestException('A select field needs at least one option');
  return cleaned;
}

@Injectable()
export class TaskFieldsService {
  constructor(private readonly tenantDb: TenantDbService) {}

  list(tenant: TenantContext, projectId?: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const hidden = await hiddenProjectIds(db, tenant);
      return db
        .select()
        .from(taskCustomField)
        .where(
          and(
            projectId ? eq(taskCustomField.projectId, projectId) : undefined,
            hidden.length
              ? notInArray(taskCustomField.projectId, hidden)
              : undefined,
          ),
        )
        .orderBy(asc(taskCustomField.createdAt));
    });
  }

  create(tenant: TenantContext, dto: CreateTaskCustomFieldDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, dto.projectId, 'manage');
      const existing = await db
        .select({ fieldKey: taskCustomField.fieldKey })
        .from(taskCustomField)
        .where(eq(taskCustomField.projectId, dto.projectId));
      const taken = new Set(existing.map((row) => row.fieldKey));
      const base = slugify(dto.label);
      let fieldKey = base;
      for (let suffix = 2; taken.has(fieldKey); suffix += 1)
        fieldKey = `${base}-${suffix}`;
      const type = dto.type ?? 'text';
      const [row] = await db
        .insert(taskCustomField)
        .values({
          projectId: dto.projectId,
          fieldKey,
          label: dto.label,
          type,
          options: cleanOptions(type, dto.options),
        })
        .returning();
      return row;
    });
  }

  update(tenant: TenantContext, id: string, dto: UpdateTaskCustomFieldDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [before] = await db
        .select()
        .from(taskCustomField)
        .where(eq(taskCustomField.id, id))
        .limit(1);
      if (!before) throw new NotFoundException('Task custom field not found');
      await requireProject(db, tenant, before.projectId, 'manage');
      const type = dto.type ?? before.type;
      const [row] = await db
        .update(taskCustomField)
        .set({
          label: dto.label,
          type,
          options: cleanOptions(type, dto.options ?? before.options),
          updatedAt: new Date(),
        })
        .where(eq(taskCustomField.id, id))
        .returning();
      return row;
    });
  }

  remove(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [row] = await tx
          .delete(taskCustomField)
          .where(eq(taskCustomField.id, id))
          .returning({
            fieldKey: taskCustomField.fieldKey,
            projectId: taskCustomField.projectId,
          });
        if (!row) throw new NotFoundException('Task custom field not found');
        // Refusing here rolls the delete back.
        await requireProject(tx, tenant, row.projectId, 'manage');
        await tx
          .update(task)
          .set({
            customFields: sql`${task.customFields} - ${row.fieldKey}::text`,
          })
          .where(eq(task.projectId, row.projectId));
        return { ok: true as const };
      }),
    );
  }
}
