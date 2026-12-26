import {
  TASK_TIMESHEET_SUBJECT,
  type TaskTimesheet,
  type TaskTimesheetEntry,
  type TaskTimesheetWeek,
} from '@boilerplate/contracts';
import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { and, asc, between, eq, gt, inArray, lt } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ApprovalsService } from '../../core/approvals';
import type { Step } from '../../core/approvals/domain/chain';
import { CORE_DB, type CoreDb } from '../../core/database/database.providers';
import { tenants } from '../../core/database/schema/core-schema';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { mergeTenantSettings } from '../../core/tenants/tenants.service';
import { employee } from '../employees/entities/employee';
import { addDays, lastDayOfWeek, weekStartOf } from './domain/week';
import { task } from './entities/task';
import { taskTimeLog } from './entities/task-collab';
import { taskTimesheet } from './entities/task-time';
import { TaskAudience, TIMESHEETS_LINK } from './events/task-audience';
import { InboxService, type Recipient } from '../notifications';
import { FeatureFlagsService } from '../../core/feature-flags/feature-flags.service';
import { TaskPeopleService } from './task-people.service';
import { lockTimeOf } from './time-lock';

type Row = typeof taskTimesheet.$inferSelect;

/** A week of one person's logged time, sent up their reporting line. */
@Injectable()
export class TaskTimesheetsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly approvals: ApprovalsService,
    private readonly people: TaskPeopleService,
    private readonly audience: TaskAudience,
    private readonly inbox: InboxService,
    private readonly features: FeatureFlagsService,
    @Inject(CORE_DB) private readonly coreDb: CoreDb,
  ) {}

  async week(tenant: TenantContext, day: string): Promise<TaskTimesheetWeek> {
    const weekStart = await this.weekStart(tenant, day);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .select()
        .from(taskTimesheet)
        .where(
          and(
            eq(taskTimesheet.userId, tenant.userId),
            eq(taskTimesheet.weekStart, weekStart),
          ),
        );
      const sheet = row ? await this.view(db, tenant, row) : null;
      // A rejected week is open again, so it shows the time as it stands now.
      const entries =
        sheet && sheet.state !== 'rejected'
          ? sheet.entries
          : await this.titled(
              db,
              tenant,
              await this.logged(db, tenant.userId, weekStart),
            );
      return { weekStart, sheet, entries };
    });
  }

  async submit(tenant: TenantContext, day: string) {
    const weekStart = await this.weekStart(tenant, day);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await lockTimeOf(tx, tenant.userId);
        const overlapping = await tx
          .select({ id: taskTimesheet.id })
          .from(taskTimesheet)
          .where(
            and(
              eq(taskTimesheet.userId, tenant.userId),
              inArray(taskTimesheet.state, ['submitted', 'approved']),
              gt(taskTimesheet.weekStart, addDays(weekStart, -7)),
              lt(taskTimesheet.weekStart, addDays(weekStart, 7)),
            ),
          );
        if (overlapping.length)
          throw new ConflictException('That week was already sent');
        const entries = await this.logged(tx, tenant.userId, weekStart);
        if (!entries.length)
          throw new ConflictException('No time is logged in that week');
        const employeeId = await this.people.employeeIdFor(tx, tenant.userId);
        if (!employeeId)
          throw new ConflictException(
            'A timesheet needs your employee record, to know who approves it',
          );
        const values = {
          state: 'submitted' as const,
          entries,
          submittedAt: new Date(),
          decidedAt: null,
        };
        const [sheet] = await tx
          .insert(taskTimesheet)
          .values({ userId: tenant.userId, weekStart, ...values })
          .onConflictDoUpdate({
            target: [taskTimesheet.userId, taskTimesheet.weekStart],
            set: values,
          })
          .returning();
        const ask = async (approver: Step['approver']) => {
          const request = await this.approvals.submit(tx, tenant, {
            subject: TASK_TIMESHEET_SUBJECT,
            subjectId: sheet.id,
            title: `Timesheet, week of ${weekStart}: ${await this.name(tx, employeeId)}`,
            subjectEmployeeId: employeeId,
            subjectUserId: tenant.userId,
            fallbackSteps: [{ approver }],
          });
          const waitingOn = await this.approvals.assignees(tx, request.id);
          return { id: request.id, someone: waitingOn.length > 0 };
        };
        // The reporting line, or the owner where that reaches nobody who can sign in.
        let request = await ask({ type: 'reporting_line' });
        if (!request.someone) {
          await this.approvals.withdraw(
            tx,
            tenant,
            TASK_TIMESHEET_SUBJECT,
            sheet.id,
          );
          request = await ask({ type: 'role', roleKey: 'owner' });
        }
        if (!request.someone)
          throw new ConflictException('Nobody else can approve this timesheet');
        await tx
          .update(taskTimesheet)
          .set({ approvalRequestId: request.id })
          .where(eq(taskTimesheet.id, sheet.id));
        await this.tell(tx, tenant, {
          eventId: request.id,
          userIds: await this.approvals.assignees(tx, request.id),
          type: 'tasks.approval.requested',
          title: `A timesheet for the week of ${weekStart} is waiting for your approval`,
        });
        return { id: sheet.id, state: sheet.state };
      }),
    );
  }

  /** Sheets waiting on the caller. */
  toApprove(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const waiting = await db
        .select()
        .from(taskTimesheet)
        .where(eq(taskTimesheet.state, 'submitted'))
        .orderBy(asc(taskTimesheet.weekStart));
      const mine: TaskTimesheet[] = [];
      for (const row of waiting)
        if (
          row.approvalRequestId &&
          (await this.approvals.assignedTo(
            db,
            row.approvalRequestId,
            tenant.userId,
          ))
        )
          mine.push(await this.view(db, tenant, row));
      return mine;
    });
  }

  /** Says so in the inbox, and by email where the person wants that. */
  async tell(
    db: NodePgDatabase,
    tenant: { tenantId: string; schemaName: string },
    note: {
      eventId: string;
      userIds: string[];
      type: 'tasks.approval.requested' | 'tasks.approval.decided';
      title: string;
    },
  ) {
    if (!(await this.features.isEnabled(tenant.tenantId, 'notifications')))
      return;
    const recipients: Recipient[] = [];
    for (const userId of note.userIds) {
      const email = await this.people.memberEmail(tenant.tenantId, userId);
      if (email)
        recipients.push({
          userId,
          email,
          type: note.type,
          title: note.title,
          body: note.title,
        });
    }
    await this.inbox.notify(db, tenant as TenantContext, {
      eventId: note.eventId,
      link: TIMESHEETS_LINK,
      recipients,
    });
  }

  private async weekStart(tenant: TenantContext, day: string) {
    const [row] = await this.coreDb
      .select({ settings: tenants.settings })
      .from(tenants)
      .where(eq(tenants.id, tenant.tenantId));
    const { general } = mergeTenantSettings(
      row?.settings as Parameters<typeof mergeTenantSettings>[0],
    );
    return weekStartOf(day.slice(0, 10), general.weekStartsOn ?? 'monday');
  }

  private async logged(
    db: NodePgDatabase,
    userId: string,
    weekStart: string,
  ): Promise<TaskTimesheetEntry[]> {
    return db
      .select({
        logId: taskTimeLog.id,
        taskId: taskTimeLog.taskId,
        taskKey: task.taskKey,
        spentOn: taskTimeLog.spentOn,
        minutes: taskTimeLog.minutes,
        billable: taskTimeLog.billable,
        note: taskTimeLog.note,
      })
      .from(taskTimeLog)
      .innerJoin(task, eq(task.id, taskTimeLog.taskId))
      .where(
        and(
          eq(taskTimeLog.userId, userId),
          between(taskTimeLog.spentOn, weekStart, lastDayOfWeek(weekStart)),
        ),
      )
      .orderBy(asc(taskTimeLog.spentOn), asc(taskTimeLog.createdAt));
  }

  /** Approving a week does not open its tasks: a reader sees the titles they could see anyway. */
  private async titled(
    db: NodePgDatabase,
    tenant: TenantContext,
    entries: TaskTimesheetEntry[],
  ) {
    const titles = new Map<string, string>();
    const ids = [...new Set(entries.map((e) => e.taskId))];
    if (ids.length)
      for (const row of await db
        .select({ id: task.id, title: task.title })
        .from(task)
        .where(inArray(task.id, ids)))
        if (
          await this.audience.canOpen(
            db,
            tenant.tenantId,
            tenant.userId,
            row.id,
          )
        )
          titles.set(row.id, row.title);
    return entries.map((e) => ({ ...e, title: titles.get(e.taskId) }));
  }

  private async name(db: NodePgDatabase, employeeId: string) {
    const [row] = await db
      .select({ name: employee.name })
      .from(employee)
      .where(eq(employee.id, employeeId));
    return row?.name ?? '';
  }

  private async view(
    db: NodePgDatabase,
    tenant: TenantContext,
    row: Row,
  ): Promise<TaskTimesheet> {
    const employeeId = await this.people.employeeIdFor(db, row.userId);
    return {
      id: row.id,
      userId: row.userId,
      employeeName: employeeId ? await this.name(db, employeeId) : null,
      weekStart: row.weekStart,
      state: row.state,
      approvalRequestId: row.approvalRequestId,
      entries: await this.titled(db, tenant, row.entries),
    };
  }
}
