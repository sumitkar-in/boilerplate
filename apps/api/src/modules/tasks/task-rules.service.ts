import { TASK_RULE_LIMITS } from '@boilerplate/contracts';
import { ConflictException, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { SaveRuleDto } from './dto/rule.dto';
import { taskRule, taskRuleRun } from './entities/task-rule';
import { task } from './entities/task';
import { requireProject } from './task-lookups';
import { statusesOf } from './task-statuses.service';
import { visibleTasks } from './task-visibility';

const RUNS_SHOWN = 20;

/** Writing a project's rules, which is for whoever manages it. */
@Injectable()
export class TaskRulesService {
  constructor(private readonly tenantDb: TenantDbService) {}

  list(tenant: TenantContext, projectId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, projectId, 'manage');
      return db
        .select()
        .from(taskRule)
        .where(eq(taskRule.projectId, projectId))
        .orderBy(asc(taskRule.createdAt));
    });
  }

  create(tenant: TenantContext, projectId: string, dto: SaveRuleDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, projectId, 'manage');
      const [{ total }] = await db
        .select({ total: count() })
        .from(taskRule)
        .where(eq(taskRule.projectId, projectId));
      if (total >= TASK_RULE_LIMITS.perProject)
        throw new ConflictException('This project has all the rules it can');
      const [row] = await db
        .insert(taskRule)
        .values({
          projectId,
          ...(await this.values(db, tenant, projectId, dto)),
        })
        .returning();
      return row;
    });
  }

  /** Saving makes the saver the owner: the rule acts with their access from now on. */
  update(tenant: TenantContext, id: string, dto: SaveRuleDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const rule = await this.require(db, tenant, id);
      const [row] = await db
        .update(taskRule)
        .set(await this.values(db, tenant, rule.projectId, dto))
        .where(eq(taskRule.id, id))
        .returning();
      return row;
    });
  }

  async remove(tenant: TenantContext, id: string) {
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.require(db, tenant, id);
      await db.delete(taskRule).where(eq(taskRule.id, id));
    });
    return { ok: true };
  }

  /** What the rule did lately. A task the reader may not open is named by nothing. */
  runs(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.require(db, tenant, id);
      return db
        .select({
          id: taskRuleRun.id,
          taskKey: task.taskKey,
          outcome: taskRuleRun.outcome,
          detail: taskRuleRun.detail,
          createdAt: taskRuleRun.createdAt,
        })
        .from(taskRuleRun)
        .innerJoin(task, eq(task.id, taskRuleRun.taskId))
        .where(and(eq(taskRuleRun.ruleId, id), visibleTasks(tenant)))
        .orderBy(desc(taskRuleRun.createdAt))
        .limit(RUNS_SHOWN);
    });
  }

  private async require(db: NodePgDatabase, tenant: TenantContext, id: string) {
    const [row] = await db.select().from(taskRule).where(eq(taskRule.id, id));
    const rule = assertFound(row, 'Rule');
    await requireProject(db, tenant, rule.projectId, 'manage');
    return rule;
  }

  private async values(
    db: NodePgDatabase,
    tenant: TenantContext,
    projectId: string,
    dto: SaveRuleDto,
  ) {
    const statuses = new Set(
      (await statusesOf(db, projectId)).map((s) => s.key),
    );
    const named = [
      dto.triggerStatus,
      ...dto.actions.map((a) => a.status),
    ].filter(Boolean);
    if (named.some((key) => !statuses.has(key!)))
      throw new ConflictException('The project has no such status');
    return {
      name: dto.name.trim(),
      trigger: dto.trigger,
      triggerStatus: dto.triggerStatus ?? null,
      triggerHours: dto.trigger === 'in_status_for' ? dto.triggerHours! : null,
      // Plain objects: the column holds JSON, not class instances.
      conditions: { ...dto.conditions },
      actions: dto.actions.map((a) => ({ ...a })),
      ownerUserId: tenant.userId,
      enabled: dto.enabled ?? true,
    };
  }
}
