import { BadRequestException, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, inArray } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { PeopleScope, RosterService } from '../people';
import type { NewCycleDto, RatingScaleDto } from './dto/review.dto';
import {
  pfAssessment,
  pfCompetency,
  pfCycle,
  pfRatingLevel,
  pfReview,
} from './entities/review';

/** Review cycles, and what they are rated against. */
@Injectable()
export class CyclesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
    private readonly roster: RosterService,
    private readonly scope: PeopleScope,
    private readonly clock: TenantClock,
  ) {}

  async setup(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => ({
      levels: await db
        .select()
        .from(pfRatingLevel)
        .orderBy(asc(pfRatingLevel.score)),
      competencies: await db
        .select()
        .from(pfCompetency)
        .orderBy(asc(pfCompetency.name)),
    }));
  }

  async setScale(tenant: TenantContext, { levels }: RatingScaleDto) {
    if (new Set(levels.map((l) => l.score)).size !== levels.length)
      throw new BadRequestException('Each score can appear once');
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await tx.delete(pfRatingLevel);
        await tx
          .insert(pfRatingLevel)
          .values(levels.map(({ score, label }) => ({ score, label })));
      }),
    );
    return this.setup(tenant);
  }

  async addCompetency(tenant: TenantContext, name: string) {
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.insert(pfCompetency).values({ name }),
    );
    return this.setup(tenant);
  }

  async setCompetency(tenant: TenantContext, id: string, active: boolean) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(pfCompetency)
        .set({ active })
        .where(eq(pfCompetency.id, id))
        .returning(),
    );
    assertFound(row, 'Competency');
    return this.setup(tenant);
  }

  async list(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const cycles = await db
        .select()
        .from(pfCycle)
        .orderBy(desc(pfCycle.periodFrom));
      const tally = await db
        .select({
          cycleId: pfReview.cycleId,
          status: pfReview.status,
          reviews: count(),
        })
        .from(pfReview)
        .groupBy(pfReview.cycleId, pfReview.status);
      return cycles.map((c) => ({
        ...c,
        counts: Object.fromEntries(
          tally
            .filter((t) => t.cycleId === c.id)
            .map((t) => [t.status, t.reviews]),
        ),
      }));
    });
  }

  async open(tenant: TenantContext, dto: NewCycleDto) {
    if (dto.periodTo < dto.periodFrom)
      throw new BadRequestException('The period ends before it starts');
    const { levels, competencies } = await this.setup(tenant);
    const [cycle] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(pfCycle)
        .values({
          ...dto,
          scale: levels,
          competencies: competencies
            .filter((c) => c.active)
            .map(({ id, name }) => ({ id, name })),
        })
        .returning(),
    );
    return { ...cycle, ...(await this.enrol(tenant, cycle.id)) };
  }

  /** Gives everyone still employed a review in the cycle. Safe to run again, for people who joined since. */
  async enrol(tenant: TenantContext, cycleId: string) {
    await this.find(tenant, cycleId);
    const active = await this.roster.activeIds(
      tenant,
      await this.clock.today(tenant),
    );
    const visible = await this.scope.employeeIds(tenant);
    const ids = visible ? active.filter((id) => visible.includes(id)) : active;
    if (!ids.length) return { enrolled: 0 };
    const managers = await this.employees.managersOf(tenant, ids);
    const enrolled = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const made = await tx
          .insert(pfReview)
          .values(
            ids.map((employeeId) => ({
              cycleId,
              employeeId,
              managerId: managers.get(employeeId) ?? null,
            })),
          )
          .onConflictDoNothing()
          .returning();
        const assessments = made.flatMap((r) => [
          { reviewId: r.id, assessorId: r.employeeId, kind: 'self' as const },
          ...(r.managerId
            ? [
                {
                  reviewId: r.id,
                  assessorId: r.managerId,
                  kind: 'manager' as const,
                },
              ]
            : []),
        ]);
        if (assessments.length)
          await tx.insert(pfAssessment).values(assessments);
        return made.length;
      }),
    );
    return { enrolled };
  }

  async release(tenant: TenantContext, cycleId: string) {
    await this.find(tenant, cycleId);
    const visible = await this.scope.employeeIds(tenant);
    const released = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(pfReview)
        .set({ status: 'released', releasedAt: new Date() })
        .where(
          and(
            eq(pfReview.cycleId, cycleId),
            eq(pfReview.status, 'approved'),
            visible ? inArray(pfReview.employeeId, visible) : undefined,
          ),
        )
        .returning(),
    );
    return { released: released.length };
  }

  async find(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(pfCycle).where(eq(pfCycle.id, id)),
    );
    assertFound(row, 'Review cycle');
    return row;
  }
}
