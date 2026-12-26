import { TenantClock } from '../../core/tenants/tenant-clock';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { CreateRecurrenceDto } from './dto/template.dto';
import { taskRecurrence } from './entities/task-recurrence';
import { contentOf } from './task-content';
import { requireProject, requireTask } from './task-lookups';

/** Tasks that are made again on a schedule. The worker makes them. */
@Injectable()
export class TaskRecurrencesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly clock: TenantClock,
  ) {}

  list(tenant: TenantContext, projectId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, projectId);
      return db
        .select()
        .from(taskRecurrence)
        .where(eq(taskRecurrence.projectId, projectId))
        .orderBy(asc(taskRecurrence.createdAt));
    });
  }

  async create(
    tenant: TenantContext,
    taskId: string,
    dto: CreateRecurrenceDto,
  ) {
    if (dto.startOn < (await this.clock.today(tenant)))
      throw new BadRequestException('Start today or later');
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const source = await requireTask(db, tenant, taskId, 'edit');
      // A repeat keeps only the content, not who may see it.
      if (source.restricted)
        throw new ConflictException('A restricted task cannot be repeated');
      const [row] = await db
        .insert(taskRecurrence)
        .values({
          projectId: source.projectId,
          content: await contentOf(db, source),
          frequency: dto.frequency,
          every: dto.every,
          startOn: dto.startOn.slice(0, 10),
          nextOn: dto.startOn.slice(0, 10),
          dueInDays: dto.dueInDays,
          createdBy: tenant.userId,
        })
        .returning();
      return row;
    });
  }

  setActive(tenant: TenantContext, id: string, active: boolean) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.require(db, tenant, id);
      const [row] = await db
        .update(taskRecurrence)
        .set({ active, lastError: null })
        .where(eq(taskRecurrence.id, id))
        .returning();
      return row;
    });
  }

  remove(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.require(db, tenant, id);
      await db.delete(taskRecurrence).where(eq(taskRecurrence.id, id));
      return { ok: true as const };
    });
  }

  private async require(
    db: Parameters<typeof requireProject>[0],
    tenant: TenantContext,
    id: string,
  ) {
    const [row] = await db
      .select({ projectId: taskRecurrence.projectId })
      .from(taskRecurrence)
      .where(eq(taskRecurrence.id, id));
    if (!row) throw new NotFoundException('Schedule not found');
    await requireProject(db, tenant, row.projectId, 'edit');
  }
}
