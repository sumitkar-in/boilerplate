import { EXPORTS_LINK } from './events/task-audience';
import {
  TASK_EXPORT_LIMITS,
  type TaskExportSchedule,
} from '@boilerplate/contracts';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, lte } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { FeatureFlagsService } from '../../core/feature-flags/feature-flags.service';
import { StorageService } from '../../core/storage/storage.service';
import { MemberAccessService } from '../../core/tenants/member-access.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { InboxService } from '../notifications/inbox.service';
import { upcoming } from './domain/recurrence';
import type { CreateExportScheduleDto } from './dto/export-schedule.dto';
import { taskExportRun, taskExportSchedule } from './entities/task-export';
import { taskProject } from './entities/task-project';
import { actingAs } from './task-acting';
import { TaskExportFiles } from './task-export-files';
import { requireProject } from './task-lookups';
import { TaskPeopleService } from './task-people.service';

type Tenant = { id: string; schemaName: string };
type Schedule = typeof taskExportSchedule.$inferSelect;

/** Each person's own regular exports. A file holds what its owner could see when it was made. */
@Injectable()
export class TaskExportSchedulesService {
  private readonly logger = new Logger(TaskExportSchedulesService.name);

  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly files: TaskExportFiles,
    private readonly storage: StorageService,
    private readonly inbox: InboxService,
    private readonly people: TaskPeopleService,
    readonly features: FeatureFlagsService,
    readonly access: MemberAccessService,
  ) {}

  list(tenant: TenantContext): Promise<TaskExportSchedule[]> {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const rows = await db
        .select({ schedule: taskExportSchedule, projectName: taskProject.name })
        .from(taskExportSchedule)
        .leftJoin(taskProject, eq(taskProject.id, taskExportSchedule.projectId))
        .where(eq(taskExportSchedule.userId, tenant.userId))
        .orderBy(asc(taskExportSchedule.createdAt));
      const runs = rows.length
        ? await db
            .select()
            .from(taskExportRun)
            .where(
              inArray(
                taskExportRun.scheduleId,
                rows.map((r) => r.schedule.id),
              ),
            )
            .orderBy(desc(taskExportRun.createdAt))
        : [];
      return rows.map(({ schedule, projectName }) => ({
        id: schedule.id,
        projectId: schedule.projectId,
        projectName,
        format: schedule.format,
        frequency: schedule.frequency,
        nextOn: schedule.nextOn,
        runs: runs
          .filter((r) => r.scheduleId === schedule.id)
          .map((r) => ({
            id: r.id,
            createdAt: r.createdAt.toISOString(),
            rowCount: r.rowCount,
            error: r.error,
          })),
      }));
    });
  }

  create(tenant: TenantContext, dto: CreateExportScheduleDto, today: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      if (dto.projectId)
        await requireProject(db, tenant, dto.projectId, 'view');
      const [{ kept }] = await db
        .select({ kept: count() })
        .from(taskExportSchedule)
        .where(eq(taskExportSchedule.userId, tenant.userId));
      if (kept >= TASK_EXPORT_LIMITS.schedulesPerUser)
        throw new ConflictException('You have enough scheduled exports');
      const [row] = await db
        .insert(taskExportSchedule)
        .values({
          ...dto,
          userId: tenant.userId,
          startOn: today,
          nextOn: today,
        })
        .returning({ id: taskExportSchedule.id });
      return row;
    });
  }

  async remove(tenant: TenantContext, id: string) {
    const keys = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const runs = await db
        .select({ key: taskExportRun.storageKey })
        .from(taskExportRun)
        .where(eq(taskExportRun.scheduleId, id));
      const [row] = await db
        .delete(taskExportSchedule)
        .where(
          and(
            eq(taskExportSchedule.id, id),
            eq(taskExportSchedule.userId, tenant.userId),
          ),
        )
        .returning({ id: taskExportSchedule.id });
      if (!row) throw new NotFoundException('Scheduled export not found');
      return runs.map((r) => r.key);
    });
    await this.discard(keys);
    return { id };
  }

  async download(tenant: TenantContext, runId: string) {
    const found = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .select({ run: taskExportRun, schedule: taskExportSchedule })
        .from(taskExportRun)
        .innerJoin(
          taskExportSchedule,
          eq(taskExportSchedule.id, taskExportRun.scheduleId),
        )
        .where(
          and(
            eq(taskExportRun.id, runId),
            eq(taskExportSchedule.userId, tenant.userId),
          ),
        );
      if (!row) throw new NotFoundException('Export not found');
      // Access lost since the file was made takes the file with it.
      if (row.schedule.projectId)
        await requireProject(db, tenant, row.schedule.projectId, 'view');
      return row;
    });
    const { storageKey, fileName } = found.run;
    if (!storageKey || !fileName)
      throw new BadRequestException('No file was made for this run');
    const { buffer } = await this.storage.getFileBuffer(storageKey);
    return { buffer, fileName, format: found.schedule.format };
  }

  /** Worker only: makes every export that is due, then moves it to its next date. */
  async runDue(tenant: Tenant, today: string): Promise<number> {
    const due = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(taskExportSchedule)
        .where(lte(taskExportSchedule.nextOn, today)),
    );
    let made = 0;
    for (const schedule of due)
      if (await this.claim(tenant, schedule, today)) {
        try {
          await this.make(tenant, schedule);
          made += 1;
        } catch (err) {
          // The date has moved on, so the failure is recorded for the owner and the others still run.
          this.logger.error(
            `Scheduled export ${schedule.id} failed: ${err instanceof Error ? err.message : 'unknown error'}`,
          );
          await this.tenantDb.withTenantDb(tenant, (db) =>
            db.insert(taskExportRun).values({
              scheduleId: schedule.id,
              error: 'The file could not be made',
            }),
          );
        }
      }
    return made;
  }

  /** Moving the date first means a second sweep cannot make the same file. */
  private claim(tenant: Tenant, schedule: Schedule, today: string) {
    const next = upcoming(
      schedule.startOn,
      schedule.frequency,
      1,
      schedule.runCount,
      today,
    );
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const rows = await db
        .update(taskExportSchedule)
        .set({ nextOn: next.nextOn, runCount: next.runs })
        .where(
          and(
            eq(taskExportSchedule.id, schedule.id),
            eq(taskExportSchedule.nextOn, schedule.nextOn),
          ),
        )
        .returning({ id: taskExportSchedule.id });
      return rows.length > 0;
    });
  }

  private async make(tenant: Tenant, schedule: Schedule) {
    const owner = await actingAs(this, tenant, schedule.userId, 'modules:read');
    // Someone who has left or lost the module gets nothing, and nobody is told.
    if (!owner) return;
    let result: Partial<typeof taskExportRun.$inferInsert>;
    try {
      const { projectId } = schedule;
      if (projectId)
        await this.tenantDb.withTenantDb(tenant, (db) =>
          requireProject(db, owner, projectId, 'view'),
        );
      const file = await this.files.build(
        owner,
        projectId ?? undefined,
        schedule.format,
        `exports/scheduled/${schedule.id}`,
      );
      result = {
        storageKey: file.key,
        fileName: file.fileName,
        rowCount: file.rowCount,
      };
    } catch (err) {
      if (!(err instanceof HttpException)) throw err;
      result = { error: err.message.slice(0, 300) };
    }
    const old = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [run] = await tx
          .insert(taskExportRun)
          .values({ ...result, scheduleId: schedule.id })
          .returning({ id: taskExportRun.id });
        if (result.storageKey) await this.tell(tx, owner, run.id);
        return this.prune(tx, schedule.id);
      }),
    );
    await this.discard(old);
  }

  private async tell(db: NodePgDatabase, owner: TenantContext, runId: string) {
    if (!(await this.features.isEnabled(owner.tenantId, 'notifications')))
      return;
    const email = await this.people.memberEmail(owner.tenantId, owner.userId);
    if (!email) return;
    const title = 'Your scheduled task export is ready';
    await this.inbox.notify(db, owner, {
      eventId: runId,
      link: EXPORTS_LINK,
      recipients: [
        {
          userId: owner.userId,
          email,
          type: 'tasks.export',
          title,
          body: title,
        },
      ],
    });
  }

  private async prune(db: NodePgDatabase, scheduleId: string) {
    const extra = await db
      .select({ id: taskExportRun.id, key: taskExportRun.storageKey })
      .from(taskExportRun)
      .where(eq(taskExportRun.scheduleId, scheduleId))
      .orderBy(desc(taskExportRun.createdAt))
      .offset(TASK_EXPORT_LIMITS.keptRuns);
    if (extra.length)
      await db.delete(taskExportRun).where(
        inArray(
          taskExportRun.id,
          extra.map((r) => r.id),
        ),
      );
    return extra.map((r) => r.key);
  }

  private async discard(keys: (string | null)[]) {
    for (const key of keys) if (key) await this.storage.deleteFile(key);
  }
}
