import { TaskIntakeService } from '../task-intake.service';
import type { TenantContext } from '../../../core/tenants/tenant-context';
import { TASK_EVENTS, TASKS_FEATURE_KEY } from '@boilerplate/contracts';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, isNull, lte, sql } from 'drizzle-orm';
import { TenantDbService } from '../../../core/database/tenant-db.service';
import { EventsService } from '../../../core/events';
import { FeatureFlagsService } from '../../../core/feature-flags/feature-flags.service';
import { TenantSweepService } from '../../../core/scheduling/tenant-sweep.service';
import { task } from '../entities/task';
import { TaskRuleEngine } from '../task-rule-engine.service';
import { taskReminder } from '../entities/task-reminder';
import {
  TASK_PERSONAL_REMINDER_JOB,
  TASK_REMINDER_QUEUE,
  TASK_RULE_JOB,
} from './task-reminder.types';

/** Worker-only consumer. Each task is reminded once until its due date changes. */
@Processor(TASK_REMINDER_QUEUE)
export class TaskReminderProcessor extends WorkerHost {
  private readonly logger = new Logger(TaskReminderProcessor.name);

  constructor(
    private readonly tenantSweep: TenantSweepService,
    private readonly featureFlags: FeatureFlagsService,
    private readonly tenantDb: TenantDbService,
    private readonly events: EventsService,
    private readonly config: ConfigService,
    private readonly rules: TaskRuleEngine,
    private readonly intake: TaskIntakeService,
  ) {
    super();
  }

  async process(job?: Job): Promise<{ reminded: number }> {
    const lead = Number(this.config.getOrThrow('TASKS_REMINDER_LEAD_HOURS'));
    const horizon = new Date(Date.now() + lead * 3_600_000);
    let reminded = 0;
    const failed: string[] = [];
    for (const tenant of await this.tenantSweep.getActiveTenants()) {
      if (!(await this.featureFlags.isEnabled(tenant.id, TASKS_FEATURE_KEY)))
        continue;
      try {
        reminded += await this.tenantDb.withTenantDb(tenant, (db) =>
          db.transaction(async (tx) => {
            if (job?.name === TASK_RULE_JOB) {
              await this.rules.sweep(tx, tenant);
              await this.intake.sweep(tx, {
                tenantId: tenant.id,
                schemaName: tenant.schemaName,
                userId: '',
              } as TenantContext);
              return 0;
            }
            if (job?.name === TASK_PERSONAL_REMINDER_JOB)
              return this.personal(tx);
            const due = await tx
              .update(task)
              .set({ remindedAt: new Date() })
              .where(
                and(
                  lte(task.dueDate, horizon),
                  isNull(task.completedAt),
                  isNull(task.archivedAt),
                  isNull(task.remindedAt),
                ),
              )
              .returning({ id: task.id });
            for (const row of due)
              await this.events.publish(tx, {
                type: TASK_EVENTS.due,
                payload: { taskId: row.id },
              });
            return due.length;
          }),
        );
      } catch (err) {
        this.logger.error(
          `Task reminders failed for tenant ${tenant.id}: ${err instanceof Error ? err.message : 'unknown error'}`,
        );
        failed.push(tenant.id);
      }
    }
    if (failed.length)
      throw new Error(`Task reminders failed for ${failed.length} tenants`);
    return { reminded };
  }

  private async personal(tx: NodePgDatabase): Promise<number> {
    // Personal reminders whose time has come.
    const asked = await tx
      .update(taskReminder)
      .set({ sentAt: new Date() })
      .where(
        and(
          lte(taskReminder.remindAt, new Date()),
          // A reminder on archived work waits; it is sent if the task comes back.
          sql`not exists (select 1 from ${task} where ${task.id} = ${taskReminder.taskId} and ${task.archivedAt} is not null)`,
          isNull(taskReminder.sentAt),
        ),
      )
      .returning({
        taskId: taskReminder.taskId,
        userId: taskReminder.userId,
      });
    for (const row of asked)
      await this.events.publish(tx, {
        type: TASK_EVENTS.reminder,
        payload: row,
      });
    return asked.length;
  }
}
