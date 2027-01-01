import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, ne, isNull, notInArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { burndown, isDateOrderValid } from './domain/sprint-rules';
import type {
  CloseTaskSprintDto,
  CreateTaskSprintDto,
  UpdateTaskSprintDto,
} from './dto/sprint.dto';
import { taskSprint } from './entities/task-sprint';
import { task } from './entities/task';
import type { AccessLevel, Caller } from './domain/access';
import { hiddenProjectIds, requireProject } from './task-lookups';

const toDate = (value: string | null | undefined) =>
  value === undefined ? undefined : value ? new Date(value) : null;

@Injectable()
export class TaskSprintsService {
  constructor(private readonly tenantDb: TenantDbService) {}

  list(tenant: TenantContext, projectId?: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const hidden = await hiddenProjectIds(db, tenant);
      return db
        .select()
        .from(taskSprint)
        .where(
          and(
            projectId ? eq(taskSprint.projectId, projectId) : undefined,
            hidden.length
              ? notInArray(taskSprint.projectId, hidden)
              : undefined,
          ),
        )
        .orderBy(asc(taskSprint.createdAt));
    });
  }

  create(tenant: TenantContext, dto: CreateTaskSprintDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, dto.projectId, 'edit');
      if (dto.status === 'closed')
        throw new ConflictException('A new sprint cannot be closed');
      const startDate = toDate(dto.startDate) ?? null;
      const endDate = toDate(dto.endDate) ?? null;
      this.assertDates(startDate, endDate);
      if (dto.status === 'active')
        await this.assertNoOtherActive(db, dto.projectId);
      const [row] = await db
        .insert(taskSprint)
        .values({
          projectId: dto.projectId,
          name: dto.name,
          goal: dto.goal ?? '',
          status: dto.status ?? 'planned',
          startDate,
          endDate,
        })
        .returning();
      return row;
    });
  }

  update(tenant: TenantContext, id: string, dto: UpdateTaskSprintDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const before = await this.require(db, tenant, id, 'edit');
      // Closing decides where unfinished tasks go, so only close() may do it.
      if (dto.status === 'closed' && before.status !== 'closed')
        throw new ConflictException(
          'Close the sprint to choose where its unfinished tasks go',
        );
      const startDate = toDate(dto.startDate);
      const endDate = toDate(dto.endDate);
      this.assertDates(
        startDate === undefined ? before.startDate : startDate,
        endDate === undefined ? before.endDate : endDate,
      );
      if (dto.status === 'active' && before.status !== 'active')
        await this.assertNoOtherActive(db, before.projectId, id);
      const [row] = await db
        .update(taskSprint)
        .set({
          name: dto.name,
          goal: dto.goal,
          status: dto.status,
          startDate,
          endDate,
          updatedAt: new Date(),
        })
        .where(eq(taskSprint.id, id))
        .returning();
      return row;
    });
  }

  /** Closes a sprint and moves its unfinished tasks to another sprint or the backlog. */
  close(tenant: TenantContext, id: string, dto: CloseTaskSprintDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const sprint = await this.require(tx, tenant, id, 'edit');
        if (sprint.status === 'closed')
          throw new ConflictException('Sprint is already closed');
        const target = dto.carryOverSprintId ?? null;
        if (target) {
          const next = await this.require(tx, tenant, target, 'edit');
          if (
            next.id === id ||
            next.projectId !== sprint.projectId ||
            next.status === 'closed'
          )
            throw new ConflictException(
              'Carry over needs another open sprint of the same project',
            );
        }
        const moved = await tx
          .update(task)
          .set({ sprintId: target, updatedAt: new Date() })
          .where(
            and(
              eq(task.sprintId, id),
              isNull(task.completedAt),
              isNull(task.archivedAt),
            ),
          )
          .returning({ id: task.id });
        const [row] = await tx
          .update(taskSprint)
          .set({ status: 'closed', updatedAt: new Date() })
          .where(eq(taskSprint.id, id))
          .returning();
        return { ...row, carriedOver: moved.length };
      }),
    );
  }

  remove(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.require(db, tenant, id, 'edit');
      // tasks.sprint_id is ON DELETE SET NULL, so the move to the backlog is part of the same statement.
      await db.delete(taskSprint).where(eq(taskSprint.id, id));
      return { ok: true as const };
    });
  }

  /** Points remaining per day. Tasks carried out of a closed sprint no longer count towards it. */
  burndown(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const sprint = await this.require(db, tenant, id, 'view');
      if (!sprint.startDate || !sprint.endDate)
        throw new BadRequestException('Set sprint start and end dates first');
      const tasks = await db
        .select({
          storyPoints: task.storyPoints,
          completedAt: task.completedAt,
        })
        .from(task)
        .where(and(eq(task.sprintId, id), isNull(task.archivedAt)));
      return burndown(tasks, sprint.startDate, sprint.endDate);
    });
  }

  private async require(
    db: NodePgDatabase,
    caller: Caller,
    id: string,
    need: AccessLevel,
  ) {
    const [row] = await db
      .select()
      .from(taskSprint)
      .where(eq(taskSprint.id, id))
      .limit(1);
    if (!row) throw new NotFoundException('Task sprint not found');
    await requireProject(db, caller, row.projectId, need);
    return row;
  }

  private assertDates(start: Date | null, end: Date | null) {
    if (!isDateOrderValid(start, end))
      throw new BadRequestException('Sprint cannot end before it starts');
  }

  private async assertNoOtherActive(
    db: NodePgDatabase,
    projectId: string,
    ignoreId?: string,
  ) {
    const [active] = await db
      .select({ id: taskSprint.id })
      .from(taskSprint)
      .where(
        and(
          eq(taskSprint.projectId, projectId),
          eq(taskSprint.status, 'active'),
          ignoreId ? ne(taskSprint.id, ignoreId) : undefined,
        ),
      )
      .limit(1);
    if (active)
      throw new ConflictException('This project already has an active sprint');
  }
}
