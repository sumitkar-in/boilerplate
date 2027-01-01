import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { CORE_DB, type CoreDb } from '../../core/database/database.providers';
import {
  tenantMemberships,
  users,
} from '../../core/database/schema/core-schema';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { SetTaskAccessDto } from './dto/access.dto';
import { task } from './entities/task';
import { taskViewer } from './entities/task-viewer';
import { requireTask } from './task-lookups';
import { spreadRestriction } from './task-restrictions';

/** Restricting one task to named people. */
@Injectable()
export class TaskAccessService {
  constructor(
    private readonly tenantDb: TenantDbService,
    @Inject(CORE_DB) private readonly coreDb: CoreDb,
  ) {}

  async get(tenant: TenantContext, taskId: string) {
    const { restricted, listed } = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => {
        const row = await requireTask(db, tenant, taskId, 'edit');
        return {
          restricted: row.restricted,
          listed: await db
            .select({ userId: taskViewer.userId })
            .from(taskViewer)
            .where(eq(taskViewer.taskId, taskId)),
        };
      },
    );
    const on = new Set(listed.map((l) => l.userId));
    const people = await this.people(tenant);
    return {
      restricted,
      people: people.map((p) => ({ ...p, listed: on.has(p.userId) })),
    };
  }

  async set(tenant: TenantContext, taskId: string, dto: SetTaskAccessDto) {
    const known = new Set((await this.people(tenant)).map((p) => p.userId));
    if (dto.userIds.some((id) => !known.has(id)))
      throw new BadRequestException('That user is not in this company');
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await requireTask(tx, tenant, taskId, 'edit');
        await tx
          .update(task)
          .set({ restricted: dto.restricted })
          .where(eq(task.id, taskId));
        await tx.delete(taskViewer).where(eq(taskViewer.taskId, taskId));
        // Whoever restricts a task must still be able to open it.
        const ids = new Set(
          dto.restricted ? [...dto.userIds, tenant.userId] : [],
        );
        if (ids.size)
          await tx
            .insert(taskViewer)
            .values([...ids].map((userId) => ({ taskId, userId })));
        // What sits below restricted work is restricted with it.
        if (dto.restricted) await spreadRestriction(tx, taskId);
      }),
    );
    return { ok: true as const };
  }

  private people(tenant: TenantContext) {
    return this.coreDb
      .select({ userId: users.id, name: users.fullName, email: users.email })
      .from(tenantMemberships)
      .innerJoin(users, eq(users.id, tenantMemberships.userId))
      .where(eq(tenantMemberships.tenantId, tenant.tenantId))
      .orderBy(asc(users.email));
  }
}
