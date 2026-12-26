import { taskToday } from './task-today';
import { TenantClock } from '../../core/tenants/tenant-clock';
import { TASKS_FEATURE_KEY, type TaskRuleAction } from '@boilerplate/contracts';
import { HttpException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, count, desc, eq, isNull, lt, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { permits } from '../../core/approvals';
import { FeatureFlagsService } from '../../core/feature-flags/feature-flags.service';
import { MemberAccessService } from '../../core/tenants/member-access.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { InboxService, type Recipient } from '../notifications';
import { isGuest } from './domain/access';
import { mayRun, meets, triggeredBy } from './domain/rules';
import { TaskAudience } from './events/task-audience';
import { RUN_DETAIL_LENGTH, taskRule, taskRuleRun } from './entities/task-rule';
import { taskStatusHistory } from './entities/task-status';
import { task } from './entities/task';
import { projectPeople } from './project-roles';
import { requireProject } from './task-lookups';
import { TaskPeopleService } from './task-people.service';
import { TasksService } from './tasks.service';

type Rule = typeof taskRule.$inferSelect;
type Task = typeof task.$inferSelect;
type Tenant = { id: string; schemaName: string };
type Happened = {
  kind: 'created' | 'status_changed';
  taskId: string;
  toStatus?: string;
  /** The rules that led here, oldest first. */
  chain: string[];
};

const HOUR = 3_600_000;

/** Runs rules: each as its owner, once, in its own savepoint. */
@Injectable()
export class TaskRuleEngine {
  constructor(
    private readonly tasks: TasksService,
    private readonly clock: TenantClock,
    private readonly access: MemberAccessService,
    private readonly people: TaskPeopleService,
    private readonly audience: TaskAudience,
    private readonly inbox: InboxService,
    private readonly features: FeatureFlagsService,
    private readonly config: ConfigService,
  ) {}

  async onEvent(
    tx: NodePgDatabase,
    tenant: Tenant,
    eventId: string,
    happened: Happened,
  ) {
    const [row] = await tx
      .select()
      .from(task)
      .where(eq(task.id, happened.taskId));
    if (!row || row.archivedAt) return;
    const rules = await tx
      .select()
      .from(taskRule)
      .where(
        and(eq(taskRule.projectId, row.projectId), eq(taskRule.enabled, true)),
      )
      .orderBy(taskRule.createdAt);
    const depth = Number(this.config.getOrThrow('TASKS_RULE_MAX_DEPTH'));
    for (const rule of rules)
      if (triggeredBy(rule, happened) && mayRun(rule.id, happened.chain, depth))
        await this.run(tx, tenant, rule, row.id, eventId, happened.chain);
  }

  /** Time triggers: overdue, and too long in one status. Each fires once per stay or due date. */
  async sweep(tx: NodePgDatabase, tenant: Tenant, at = new Date()) {
    const rules = await tx
      .select()
      .from(taskRule)
      .where(
        and(
          eq(taskRule.enabled, true),
          sql`${taskRule.trigger} in ('overdue', 'in_status_for')`,
        ),
      );
    for (const rule of rules) {
      const open = and(
        eq(task.projectId, rule.projectId),
        isNull(task.completedAt),
        isNull(task.archivedAt),
      );
      if (rule.trigger === 'overdue') {
        const late = await tx
          .select()
          .from(task)
          .where(
            and(
              open,
              lt(
                task.dueDate,
                await taskToday(this.clock, { tenantId: tenant.id }, at),
              ),
            ),
          );
        for (const row of late)
          await this.run(
            tx,
            tenant,
            rule,
            row.id,
            `overdue:${row.dueDate!.toISOString()}`,
            [],
          );
        continue;
      }
      const waiting = await tx
        .select()
        .from(task)
        .where(
          and(
            open,
            rule.triggerStatus
              ? eq(task.status, rule.triggerStatus)
              : undefined,
          ),
        );
      const before = at.getTime() - rule.triggerHours! * HOUR;
      for (const row of waiting) {
        const [entered] = await tx
          .select({ at: taskStatusHistory.changedAt })
          .from(taskStatusHistory)
          .where(eq(taskStatusHistory.taskId, row.id))
          .orderBy(desc(taskStatusHistory.changedAt))
          .limit(1);
        const since = entered?.at ?? row.createdAt;
        if (since.getTime() <= before)
          await this.run(
            tx,
            tenant,
            rule,
            row.id,
            `status:${since.toISOString()}`,
            [],
          );
      }
    }
  }

  private async run(
    tx: NodePgDatabase,
    tenant: Tenant,
    rule: Rule,
    taskId: string,
    runKey: string,
    chain: string[],
  ) {
    const [row] = await tx.select().from(task).where(eq(task.id, taskId));
    if (!row || !meets(row, rule.conditions)) return;
    // Claimed first: an event replayed, or a second sweep, finds it taken.
    const [claim] = await tx
      .insert(taskRuleRun)
      .values({ ruleId: rule.id, taskId, runKey })
      .onConflictDoNothing()
      .returning({ id: taskRuleRun.id });
    if (!claim) return;
    const note = (outcome: 'refused' | 'skipped', detail: string) =>
      tx
        .update(taskRuleRun)
        .set({ outcome, detail: detail.slice(0, RUN_DETAIL_LENGTH) })
        .where(eq(taskRuleRun.id, claim.id));
    const owner = await this.owner(tenant, rule);
    if (!owner)
      return note('skipped', 'Its owner is no longer an active member');
    try {
      await tx.transaction(async (savepoint) => {
        await requireProject(savepoint, owner, rule.projectId, 'manage');
        for (const action of rule.actions)
          await this.act(savepoint, owner, rule, taskId, claim.id, action, [
            ...chain,
            rule.id,
          ]);
      });
    } catch (err) {
      // A refusal is this rule's answer and leaves the others to run; anything else is retried.
      if (!(err instanceof HttpException)) throw err;
      await note('refused', err.message);
    }
  }

  private async owner(tenant: Tenant, rule: Rule) {
    if (!(await this.features.isEnabled(tenant.id, TASKS_FEATURE_KEY)))
      return null;
    const member = await this.access.resolve(tenant.id, rule.ownerUserId);
    if (!member) return null;
    const caller = {
      tenantId: tenant.id,
      schemaName: tenant.schemaName,
      userId: rule.ownerUserId,
      role: member.role,
      roleKey: member.roleKey,
      permissions: member.permissions,
      isSuperAdmin: member.isSuperAdmin,
    } as TenantContext;
    return !isGuest(caller) && permits(caller, 'modules:update')
      ? caller
      : null;
  }

  private async act(
    tx: NodePgDatabase,
    owner: TenantContext,
    rule: Rule,
    taskId: string,
    runId: string,
    action: TaskRuleAction,
    chain: string[],
  ) {
    const [row] = await tx.select().from(task).where(eq(task.id, taskId));
    const change = (patch: Parameters<TasksService['applyRuled']>[3]) =>
      this.tasks.applyRuled(tx, owner, taskId, patch, chain);
    if (action.type === 'set_status') {
      if (row.status !== action.status) await change({ status: action.status });
    } else if (action.type === 'set_priority') {
      await change({ priority: action.priority as Task['priority'] });
    } else if (action.type === 'add_label') {
      if (!row.labels.includes(action.label!))
        await change({ labels: [...row.labels, action.label!] });
    } else if (action.type === 'assign') {
      const who = await this.pick(tx, owner, rule, action);
      if (who) await change({ primaryAssigneeId: who, assigneeIds: [who] });
    } else await this.tell(tx, owner, rule, row, runId, action);
  }

  /** Someone on the project who has an employee record and can do the work: never a guest or a viewer. */
  private async pick(
    tx: NodePgDatabase,
    owner: TenantContext,
    rule: Rule,
    action: TaskRuleAction,
  ): Promise<string | null> {
    if (action.strategy === 'person') return action.employeeId!;
    const ids: string[] = [];
    for (const person of await projectPeople(tx, rule.projectId)) {
      if (person.role === 'viewer') continue;
      const member = await this.access.resolve(owner.tenantId, person.userId);
      if (!member || isGuest({ userId: person.userId, ...member })) continue;
      const employeeId = await this.people.employeeIdFor(tx, person.userId);
      if (employeeId) ids.push(employeeId);
    }
    ids.sort();
    if (!ids.length) return null;
    if (action.strategy === 'round_robin') {
      // The update locks the rule, so two runs cannot take the same turn.
      const [{ turn }] = await tx
        .update(taskRule)
        .set({ turn: sql`${taskRule.turn} + 1` })
        .where(eq(taskRule.id, rule.id))
        .returning({ turn: taskRule.turn });
      return ids[(turn - 1) % ids.length];
    }
    const load = await Promise.all(
      ids.map(async (id) => {
        const [{ total }] = await tx
          .select({ total: count() })
          .from(task)
          .where(
            and(
              isNull(task.completedAt),
              isNull(task.archivedAt),
              sql`${task.assigneeIds} ? ${id}`,
            ),
          );
        return { id, total };
      }),
    );
    return load.sort((a, b) => a.total - b.total)[0].id;
  }

  private async tell(
    tx: NodePgDatabase,
    owner: TenantContext,
    rule: Rule,
    row: Task,
    runId: string,
    action: TaskRuleAction,
  ) {
    if (!(await this.features.isEnabled(owner.tenantId, 'notifications')))
      return;
    let userIds: string[];
    if (action.to === 'managers')
      userIds = (await projectPeople(tx, row.projectId))
        .filter((p) => p.role === 'manager')
        .map((p) => p.userId);
    else {
      const emails = await this.people.employeeEmails(tx, row.assigneeIds);
      userIds = [
        ...(await this.people.userIdsByEmail(owner.tenantId, emails)).values(),
      ];
    }
    const recipients: Recipient[] = [];
    for (const userId of new Set(userIds)) {
      if (!(await this.audience.canOpen(tx, owner.tenantId, userId, row.id)))
        continue;
      const email = await this.people.userEmail(userId);
      const title = `[${row.taskKey}] ${rule.name}: ${row.title}`;
      if (email)
        recipients.push({
          userId,
          email,
          type: 'tasks.rule',
          title,
          body: title,
        });
    }
    // The run's own id, so this is not mistaken for the notice about the change that set the rule off.
    await this.inbox.notify(tx, owner, {
      eventId: runId,
      link: `/tasks/${row.taskKey}`,
      recipients,
    });
  }
}
