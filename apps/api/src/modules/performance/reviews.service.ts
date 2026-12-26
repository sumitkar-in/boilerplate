import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNotNull } from 'drizzle-orm';
import { PERFORMANCE_REVIEW_SUBJECT } from '@boilerplate/contracts';
import { ApprovalsService } from '../../core/approvals';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { PeopleScope, UserLinksService } from '../people';
import { progressPercent } from './domain/progress';
import { averageScore, goalScore } from './domain/score';
import type { AssessmentDto, ReviewerDto } from './dto/review.dto';
import { pfGoal } from './entities/goal';
import { pfAssessment, pfCycle, pfReview } from './entities/review';
import type { GoalActor } from './goals.service';

type Review = typeof pfReview.$inferSelect;
type Assessment = typeof pfAssessment.$inferSelect;
type Viewer = 'employee' | 'manager' | 'hr';

/** Who may decide a review when no approval chain names anyone. */
const APPROVE = 'performance:reviews:approve';

@Injectable()
export class ReviewsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
    private readonly links: UserLinksService,
    private readonly scope: PeopleScope,
    private readonly approvals: ApprovalsService,
  ) {}

  /** The caller's own reviews, and those of the people whose review they write. */
  async mine(tenant: TenantContext) {
    const self = await this.links.self(tenant);
    return {
      own: await this.listWhere(tenant, eq(pfReview.employeeId, self.id)),
      toManage: await this.listWhere(tenant, eq(pfReview.managerId, self.id)),
      toWrite: await this.toWrite(tenant, self.id),
    };
  }

  async inCycle(tenant: TenantContext, cycleId: string) {
    const visible = await this.scope.employeeIds(tenant);
    return this.listWhere(
      tenant,
      and(
        eq(pfReview.cycleId, cycleId),
        visible ? inArray(pfReview.employeeId, visible) : undefined,
      ),
    );
  }

  /** One review, cut down to what this viewer may read. */
  async view(tenant: TenantContext, id: string, actor: GoalActor) {
    const { review, viewer } = await this.open(tenant, id, actor);
    const [cycle, all, goals] = await this.tenantDb.withTenantDb(
      tenant,
      async (db) =>
        [
          (
            await db
              .select()
              .from(pfCycle)
              .where(eq(pfCycle.id, review.cycleId))
          )[0],
          await db
            .select()
            .from(pfAssessment)
            .where(eq(pfAssessment.reviewId, id))
            .orderBy(asc(pfAssessment.kind)),
          await db
            .select()
            .from(pfGoal)
            .where(eq(pfGoal.employeeId, review.employeeId)),
        ] as const,
    );
    const names = await this.employees.namesOf(tenant, [
      review.employeeId,
      ...all.map((a) => a.assessorId),
    ]);
    const released = review.status === 'released';
    const hidden = viewer === 'employee';
    const named = (a: Assessment) => ({
      ...a,
      assessorName: names.get(a.assessorId) ?? '',
    });
    const peers = all.filter(
      (a) => (a.kind === 'peer' || a.kind === 'report') && a.submittedAt,
    );
    return {
      ...review,
      finalScore: hidden && !released ? null : review.finalScore,
      employeeName: names.get(review.employeeId) ?? '',
      viewer,
      cycle,
      goalScore: goalScore(
        goals
          .filter(
            (g) =>
              g.status !== 'cancelled' &&
              (!g.dueOn ||
                (g.dueOn >= cycle.periodFrom && g.dueOn <= cycle.periodTo)),
          )
          .map((g) => ({
            weight: g.weight,
            progress: progressPercent(
              g.startValue,
              g.targetValue,
              g.currentValue,
            ),
          })),
      ),
      // The person reviewed reads their own words at once, their manager's once released, and never who else wrote.
      assessments: hidden
        ? all
            .filter(
              (a) => a.kind === 'self' || (a.kind === 'manager' && released),
            )
            .map(named)
        : all.map(named),
      feedback:
        hidden && released
          ? {
              responses: peers.length,
              score: averageScore(peers.flatMap((a) => a.ratings)),
              comments: peers
                .map((a) => a.comment)
                .filter(Boolean)
                .sort(),
            }
          : null,
    };
  }

  async write(tenant: TenantContext, id: string, dto: AssessmentDto) {
    const self = await this.links.self(tenant);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(pfAssessment).where(eq(pfAssessment.id, id)),
    );
    assertFound(row, 'Assessment');
    if (row.assessorId !== self.id)
      throw new ForbiddenException("This assessment is someone else's");
    const review = await this.find(tenant, row.reviewId);
    if (review.status !== 'open' || row.submittedAt)
      throw new ConflictException('This assessment can no longer be changed');
    const [cycle] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(pfCycle).where(eq(pfCycle.id, review.cycleId)),
    );
    this.check(cycle, dto);
    const [saved] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(pfAssessment)
        .set({
          ratings: dto.ratings,
          comment: dto.comment ?? '',
          submittedAt: dto.submit ? new Date() : null,
        })
        .where(eq(pfAssessment.id, id))
        .returning(),
    );
    return saved;
  }

  async addReviewer(
    tenant: TenantContext,
    id: string,
    { employeeId, kind }: ReviewerDto,
    actor: GoalActor,
  ) {
    const { review } = await this.manage(tenant, id, actor);
    if (review.status !== 'open')
      throw new ConflictException('This review is no longer open');
    if (employeeId === review.employeeId)
      throw new BadRequestException('Nobody is their own peer');
    await this.employees.findOne(tenant, employeeId);
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(pfAssessment)
        .values({ reviewId: id, assessorId: employeeId, kind }),
    );
    return this.view(tenant, id, actor);
  }

  /** Sends a finished review for approval. */
  async submit(tenant: TenantContext, id: string, actor: GoalActor) {
    const { review } = await this.manage(tenant, id, actor);
    const login = await this.links.userIdFor(tenant, review.employeeId);
    const name = (
      await this.employees.namesOf(tenant, [review.employeeId])
    ).get(review.employeeId);
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [written] = await tx
          .select()
          .from(pfAssessment)
          .where(
            and(
              eq(pfAssessment.reviewId, id),
              eq(pfAssessment.kind, 'manager'),
              isNotNull(pfAssessment.submittedAt),
            ),
          );
        if (!written)
          throw new ConflictException('Submit the manager assessment first');
        const [moved] = await tx
          .update(pfReview)
          .set({
            status: 'pending',
            finalScore: averageScore(written.ratings),
          })
          .where(and(eq(pfReview.id, id), eq(pfReview.status, 'open')))
          .returning();
        if (!moved)
          throw new ConflictException('This review is no longer open');
        await this.approvals.submit(tx, tenant, {
          subject: PERFORMANCE_REVIEW_SUBJECT,
          subjectId: id,
          title: `Performance review: ${name ?? ''}`,
          subjectEmployeeId: review.employeeId,
          subjectUserId: login,
          overridePermission: APPROVE,
        });
      }),
    );
    return this.view(tenant, id, actor);
  }

  private check(
    cycle: typeof pfCycle.$inferSelect,
    { ratings, submit }: AssessmentDto,
  ) {
    const scores = new Set(cycle.scale.map((l) => l.score));
    const known = new Set(cycle.competencies.map((c) => c.id));
    const rated = new Set(ratings.map((r) => r.competencyId));
    if (
      rated.size !== ratings.length ||
      ratings.some((r) => !known.has(r.competencyId) || !scores.has(r.score))
    )
      throw new BadRequestException('Rate each competency once, on the scale');
    if (submit && rated.size !== known.size)
      throw new BadRequestException('Rate every competency before submitting');
  }

  private async manage(tenant: TenantContext, id: string, actor: GoalActor) {
    const opened = await this.open(tenant, id, actor);
    if (opened.viewer === 'employee')
      throw new ForbiddenException('Only the manager or HR can do that');
    return opened;
  }

  private async open(
    tenant: TenantContext,
    id: string,
    actor: GoalActor,
  ): Promise<{ review: Review; viewer: Viewer }> {
    const review = await this.find(tenant, id);
    if (actor === 'hr') {
      await this.scope.assertEmployee(tenant, review.employeeId);
      return { review, viewer: 'hr' };
    }
    const self = await this.links.self(tenant);
    if (review.employeeId === self.id) return { review, viewer: 'employee' };
    if (review.managerId === self.id) return { review, viewer: 'manager' };
    throw new ForbiddenException('This review is not yours to read');
  }

  private async find(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(pfReview).where(eq(pfReview.id, id)),
    );
    assertFound(row, 'Review');
    return row;
  }

  private async listWhere(
    tenant: TenantContext,
    where: ReturnType<typeof and>,
  ) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ review: pfReview, cycle: pfCycle.name })
        .from(pfReview)
        .innerJoin(pfCycle, eq(pfCycle.id, pfReview.cycleId))
        .where(where)
        .orderBy(desc(pfReview.createdAt)),
    );
    const names = await this.employees.namesOf(
      tenant,
      rows.map((r) => r.review.employeeId),
    );
    return rows.map(({ review, cycle }) => ({
      id: review.id,
      cycle,
      status: review.status,
      employeeId: review.employeeId,
      employeeName: names.get(review.employeeId) ?? '',
    }));
  }

  private async toWrite(tenant: TenantContext, assessorId: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          assessment: pfAssessment,
          employeeId: pfReview.employeeId,
          cycle: pfCycle,
        })
        .from(pfAssessment)
        .innerJoin(pfReview, eq(pfReview.id, pfAssessment.reviewId))
        .innerJoin(pfCycle, eq(pfCycle.id, pfReview.cycleId))
        .where(
          and(
            eq(pfAssessment.assessorId, assessorId),
            eq(pfReview.status, 'open'),
          ),
        ),
    );
    const names = await this.employees.namesOf(
      tenant,
      rows.map((r) => r.employeeId),
    );
    return rows
      .filter((r) => !r.assessment.submittedAt)
      .map(({ assessment, employeeId, cycle }) => ({
        ...assessment,
        employeeName: names.get(employeeId) ?? '',
        cycle: cycle.name,
        scale: cycle.scale,
        competencies: cycle.competencies,
      }));
  }
}
