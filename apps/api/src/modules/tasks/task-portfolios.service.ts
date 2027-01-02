import type { TaskPortfolio } from '@boilerplate/contracts';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNull,
  notInArray,
  sql,
} from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { SavePortfolioDto } from './dto/portfolio.dto';
import { task } from './entities/task';
import { taskPortfolio, taskPortfolioProject } from './entities/task-portfolio';
import { taskProject } from './entities/task-project';
import { taskProjectUpdate } from './entities/task-project-update';
import { hiddenProjectIds } from './task-lookups';
import { taskToday } from './task-today';
import { visibleTasks } from './task-visibility';

@Injectable()
export class TaskPortfoliosService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly clock: TenantClock,
  ) {}

  async list(tenant: TenantContext): Promise<TaskPortfolio[]> {
    const today = await taskToday(this.clock, tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const portfolios = await db
        .select()
        .from(taskPortfolio)
        .orderBy(asc(taskPortfolio.name));
      const hidden = new Set(await hiddenProjectIds(db, tenant));
      const members = (
        await db
          .select({
            portfolioId: taskPortfolioProject.portfolioId,
            id: taskProject.id,
            code: taskProject.code,
            name: taskProject.name,
          })
          .from(taskPortfolioProject)
          .innerJoin(
            taskProject,
            eq(taskProject.id, taskPortfolioProject.projectId),
          )
          .orderBy(asc(taskProject.name))
      ).filter((m) => !hidden.has(m.id));
      const ids = [...new Set(members.map((m) => m.id))];
      const figures = await this.figures(db, tenant, ids, today);
      const health = await this.health(db, ids);
      return portfolios.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        projects: members
          .filter((m) => m.portfolioId === p.id)
          .map(({ id, code, name }) => ({
            id,
            code,
            name,
            health: health.get(id) ?? null,
            total: figures.get(id)?.total ?? 0,
            done: figures.get(id)?.done ?? 0,
            overdue: figures.get(id)?.overdue ?? 0,
          })),
      }));
    });
  }

  create(tenant: TenantContext, { projectIds, ...values }: SavePortfolioDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [row] = await tx
          .insert(taskPortfolio)
          .values(values)
          .returning({ id: taskPortfolio.id });
        await this.setProjects(tx, row.id, projectIds);
        return row;
      }),
    );
  }

  update(
    tenant: TenantContext,
    id: string,
    { projectIds, ...values }: SavePortfolioDto,
  ) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [row] = await tx
          .update(taskPortfolio)
          .set(values)
          .where(eq(taskPortfolio.id, id))
          .returning({ id: taskPortfolio.id });
        if (!row) throw new NotFoundException('Portfolio not found');
        // The caller was never shown these, so leaving them out was not their choice.
        const hidden = await hiddenProjectIds(tx, tenant);
        await this.setProjects(tx, id, projectIds, hidden);
        return row;
      }),
    );
  }

  remove(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .delete(taskPortfolio)
        .where(eq(taskPortfolio.id, id))
        .returning({ id: taskPortfolio.id });
      if (!row) throw new NotFoundException('Portfolio not found');
      return row;
    });
  }

  private async setProjects(
    tx: NodePgDatabase,
    portfolioId: string,
    projectIds: string[],
    keep: string[] = [],
  ) {
    if (projectIds.length) {
      const found = await tx
        .select({ id: taskProject.id })
        .from(taskProject)
        .where(inArray(taskProject.id, projectIds));
      if (found.length !== projectIds.length)
        throw new BadRequestException('Unknown project');
    }
    await tx
      .delete(taskPortfolioProject)
      .where(
        and(
          eq(taskPortfolioProject.portfolioId, portfolioId),
          keep.length
            ? notInArray(taskPortfolioProject.projectId, keep)
            : undefined,
        ),
      );
    if (projectIds.length)
      await tx
        .insert(taskPortfolioProject)
        .values(projectIds.map((projectId) => ({ portfolioId, projectId })))
        .onConflictDoNothing();
  }

  private async figures(
    db: NodePgDatabase,
    tenant: TenantContext,
    ids: string[],
    today: Date,
  ) {
    if (!ids.length) return new Map<string, never>();
    const rows = await db
      .select({
        projectId: task.projectId,
        total: count(),
        done: count(task.completedAt),
        overdue:
          sql<number>`count(*) filter (where ${task.completedAt} is null and ${task.dueDate} < ${today.toISOString()})`.mapWith(
            Number,
          ),
      })
      .from(task)
      .where(
        and(
          inArray(task.projectId, ids),
          isNull(task.archivedAt),
          visibleTasks(tenant),
        ),
      )
      .groupBy(task.projectId);
    return new Map(rows.map((r) => [r.projectId, r]));
  }

  private async health(db: NodePgDatabase, ids: string[]) {
    if (!ids.length) return new Map<string, never>();
    const rows = await db
      .selectDistinctOn([taskProjectUpdate.projectId], {
        projectId: taskProjectUpdate.projectId,
        health: taskProjectUpdate.health,
      })
      .from(taskProjectUpdate)
      .where(inArray(taskProjectUpdate.projectId, ids))
      .orderBy(taskProjectUpdate.projectId, desc(taskProjectUpdate.createdAt));
    return new Map(rows.map((r) => [r.projectId, r.health]));
  }
}
