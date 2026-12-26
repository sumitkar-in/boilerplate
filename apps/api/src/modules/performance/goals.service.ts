import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { desc, eq, inArray } from 'drizzle-orm';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { PeopleScope, UserLinksService } from '../people';
import { progressPercent } from './domain/progress';
import type {
  GoalChangesDto,
  GoalProgressDto,
  NewGoalDto,
} from './dto/goal.dto';
import { pfGoal, pfGoalUpdate } from './entities/goal';

type Goal = typeof pfGoal.$inferSelect;

const LIST: ListQueryConfig = {
  fields: {
    createdAt: pfGoal.createdAt,
    title: pfGoal.title,
    status: pfGoal.status,
    kind: pfGoal.kind,
    dueOn: pfGoal.dueOn,
  },
  searchFields: ['title'],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

/** Who is asking: the person themselves, someone above them, or HR through its own routes. */
export type GoalActor = 'own' | 'hr';

/** Goals, KPIs and OKRs, and how far along each one is. */
@Injectable()
export class GoalsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
    private readonly links: UserLinksService,
    private readonly scope: PeopleScope,
  ) {}

  async mine(tenant: TenantContext) {
    const rows = await this.of(tenant, [(await this.links.self(tenant)).id]);
    // Status and target of a goal someone else set are theirs to change.
    return rows.map((r) => ({ ...r, canEdit: r.createdBy === tenant.userId }));
  }

  async team(tenant: TenantContext) {
    return this.of(tenant, await this.reports(tenant));
  }

  async all(tenant: TenantContext, query: ListQueryDto) {
    const ids = await this.scope.employeeIds(tenant);
    const page = await this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(
        db,
        pfGoal,
        query,
        LIST,
        ids ? [inArray(pfGoal.employeeId, ids)] : [],
      ),
    );
    return { ...page, rows: await this.shape(tenant, page.rows) };
  }

  async add(
    tenant: TenantContext,
    employeeId: string,
    dto: NewGoalDto,
    actor: GoalActor,
  ) {
    await this.allow(tenant, employeeId, actor);
    if (dto.parentId) {
      const parent = await this.find(tenant, dto.parentId);
      if (parent.employeeId !== employeeId)
        throw new BadRequestException(
          'A key result belongs under a goal of the same person',
        );
    }
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(pfGoal)
        .values({
          ...dto,
          kind: dto.kind ?? 'goal',
          employeeId,
          currentValue: dto.startValue,
          createdBy: tenant.userId,
        })
        .returning(),
    );
    return (await this.shape(tenant, [row]))[0];
  }

  async update(
    tenant: TenantContext,
    id: string,
    dto: GoalChangesDto,
    actor: GoalActor,
  ) {
    const goal = await this.find(tenant, id);
    const who = await this.allow(tenant, goal.employeeId, actor);
    // A goal someone else set for you is theirs to change; you record how far you are.
    if (who === 'self' && goal.createdBy !== tenant.userId)
      throw new ForbiddenException('Only whoever set this goal can change it');
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(pfGoal)
        .set({ ...dto, updatedAt: new Date() })
        .where(eq(pfGoal.id, id))
        .returning(),
    );
    return (await this.shape(tenant, [row]))[0];
  }

  async record(
    tenant: TenantContext,
    id: string,
    dto: GoalProgressDto,
    actor: GoalActor,
  ) {
    const goal = await this.find(tenant, id);
    await this.allow(tenant, goal.employeeId, actor);
    if (goal.status !== 'active')
      throw new BadRequestException('This goal is closed');
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await tx
          .insert(pfGoalUpdate)
          .values({ ...dto, goalId: id, createdBy: tenant.userId });
        await tx
          .update(pfGoal)
          .set({ currentValue: dto.value, updatedAt: new Date() })
          .where(eq(pfGoal.id, id));
      }),
    );
    return this.history(tenant, id, actor);
  }

  async history(tenant: TenantContext, id: string, actor: GoalActor) {
    const goal = await this.find(tenant, id);
    await this.allow(tenant, goal.employeeId, actor);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(pfGoalUpdate)
        .where(eq(pfGoalUpdate.goalId, id))
        .orderBy(desc(pfGoalUpdate.createdAt)),
    );
  }

  private async reports(tenant: TenantContext) {
    const self = await this.links.self(tenant);
    return this.employees.reportIds(tenant, self.id);
  }

  private async allow(
    tenant: TenantContext,
    employeeId: string,
    actor: GoalActor,
  ): Promise<'self' | 'manager' | 'hr'> {
    if (actor === 'hr') {
      await this.scope.assertEmployee(tenant, employeeId);
      return 'hr';
    }
    const self = await this.links.self(tenant);
    if (self.id === employeeId) return 'self';
    if ((await this.reports(tenant)).includes(employeeId)) return 'manager';
    throw new ForbiddenException('Not one of your reports');
  }

  private async find(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(pfGoal).where(eq(pfGoal.id, id)),
    );
    assertFound(row, 'Goal');
    return row;
  }

  private async of(tenant: TenantContext, employeeIds: string[]) {
    if (!employeeIds.length) return [];
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(pfGoal)
        .where(inArray(pfGoal.employeeId, employeeIds))
        .orderBy(desc(pfGoal.createdAt)),
    );
    return this.shape(tenant, rows);
  }

  private async shape(tenant: TenantContext, rows: Goal[]) {
    const names = await this.employees.namesOf(
      tenant,
      rows.map((r) => r.employeeId),
    );
    return rows.map((r) => ({
      ...r,
      employeeName: names.get(r.employeeId) ?? '',
      progress: progressPercent(r.startValue, r.targetValue, r.currentValue),
    }));
  }
}
