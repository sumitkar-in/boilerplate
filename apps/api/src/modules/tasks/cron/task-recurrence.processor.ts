import { TaskExportSchedulesService } from '../task-export-schedules.service';
import { TenantClock } from '../../../core/tenants/tenant-clock';
import { TASKS_FEATURE_KEY } from '@boilerplate/contracts';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { HttpException, Inject, Logger } from '@nestjs/common';
import { and, eq, lte } from 'drizzle-orm';
import {
  CORE_DB,
  type CoreDb,
} from '../../../core/database/database.providers';
import { tenantMemberships } from '../../../core/database/schema/core-schema';
import { TenantDbService } from '../../../core/database/tenant-db.service';
import { FeatureFlagsService } from '../../../core/feature-flags/feature-flags.service';
import { TenantSweepService } from '../../../core/scheduling/tenant-sweep.service';
import { addDays, upcoming } from '../domain/recurrence';
import { taskRecurrence } from '../entities/task-recurrence';
import { TasksService } from '../tasks.service';
import { TASK_RECURRENCE_QUEUE } from './task-recurrence.types';

type Tenant = Awaited<
  ReturnType<TenantSweepService['getActiveTenants']>
>[number];

/** Worker-only consumer. Each due schedule makes one task or export, then moves to its next date. */
@Processor(TASK_RECURRENCE_QUEUE)
export class TaskRecurrenceProcessor extends WorkerHost {
  private readonly logger = new Logger(TaskRecurrenceProcessor.name);

  constructor(
    private readonly tenantSweep: TenantSweepService,
    private readonly featureFlags: FeatureFlagsService,
    private readonly tenantDb: TenantDbService,
    private readonly tasks: TasksService,
    private readonly exports: TaskExportSchedulesService,
    private readonly clock: TenantClock,
    @Inject(CORE_DB) private readonly coreDb: CoreDb,
  ) {
    super();
  }

  async process(): Promise<{ created: number }> {
    let created = 0;
    const failed: string[] = [];
    for (const tenant of await this.tenantSweep.getActiveTenants()) {
      if (!(await this.featureFlags.isEnabled(tenant.id, TASKS_FEATURE_KEY)))
        continue;
      try {
        const today = await this.clock.today({ tenantId: tenant.id });
        created += await this.sweep(tenant, today);
        await this.exports.runDue(tenant, today);
      } catch (err) {
        this.logger.error(
          `Repeating tasks failed for tenant ${tenant.id}: ${err instanceof Error ? err.message : 'unknown error'}`,
        );
        failed.push(tenant.id);
      }
    }
    if (failed.length)
      throw new Error(`Repeating tasks failed for ${failed.length} tenants`);
    return { created };
  }

  private async sweep(tenant: Tenant, today: string): Promise<number> {
    const due = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: taskRecurrence.id })
        .from(taskRecurrence)
        .where(
          and(
            eq(taskRecurrence.active, true),
            lte(taskRecurrence.nextOn, today),
          ),
        ),
    );
    let created = 0;
    let broken = 0;
    // One schedule's fault must not stop the others.
    for (const { id } of due) {
      try {
        if (await this.run(tenant, id, today)) created += 1;
      } catch (err) {
        broken += 1;
        this.logger.error(
          `Repeating task ${id} failed: ${err instanceof Error ? err.message : 'unknown error'}`,
        );
      }
    }
    if (broken) throw new Error(`${broken} repeating tasks failed`);
    return created;
  }

  /** The row lock and the date check together stop a second sweep from making a second copy. */
  private async run(tenant: Tenant, id: string, today: string) {
    try {
      return await this.tenantDb.withTenantDb(tenant, (db) =>
        db.transaction(async (tx) => {
          const [row] = await tx
            .select()
            .from(taskRecurrence)
            .where(eq(taskRecurrence.id, id))
            .for('update');
          if (!row || !row.active || row.nextOn > today) return false;
          const [member] = await this.coreDb
            .select({
              role: tenantMemberships.role,
              roleKey: tenantMemberships.roleKey,
            })
            .from(tenantMemberships)
            .where(
              and(
                eq(tenantMemberships.tenantId, tenant.id),
                eq(tenantMemberships.userId, row.createdBy),
              ),
            );
          if (!member) {
            await tx
              .update(taskRecurrence)
              .set({ active: false, lastError: 'Its creator has left' })
              .where(eq(taskRecurrence.id, id));
            return false;
          }
          await this.tasks.insertFrom(
            tx,
            { userId: row.createdBy, ...member },
            row.projectId,
            row.content,
            row.dueInDays === null
              ? undefined
              : addDays(row.nextOn, row.dueInDays),
          );
          await tx
            .update(taskRecurrence)
            .set({
              ...upcoming(
                row.startOn,
                row.frequency,
                row.every,
                row.runs,
                today,
              ),
              lastError: null,
            })
            .where(eq(taskRecurrence.id, id));
          return true;
        }),
      );
    } catch (err) {
      // A refusal (archived project, lost access, full column) is the schedule's to report, not a crash.
      if (!(err instanceof HttpException)) throw err;
      await this.tenantDb.withTenantDb(tenant, (db) =>
        db
          .update(taskRecurrence)
          .set({ lastError: err.message.slice(0, 255) })
          .where(eq(taskRecurrence.id, id)),
      );
      return false;
    }
  }
}
