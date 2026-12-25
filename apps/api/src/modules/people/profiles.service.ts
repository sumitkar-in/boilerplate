import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lte,
  notInArray,
  or,
  type SQL,
} from 'drizzle-orm';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { NumberingService } from '../../core/numbering';
import { BranchesService, LegalEntitiesService } from '../../core/org';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import {
  HrRuleError,
  isActiveFor,
  validateDates,
  validateRejoin,
} from './domain/hr';
import { addMonths } from './domain/probation';
import { employmentStatus } from './domain/status';
import { statusWhere } from './status-filter';
import { SuspensionsService } from './suspensions.service';
import type {
  CreateProfileDto,
  ProfileQueryDto,
  RejoinDto,
  UpdateProfileDto,
} from './dto/people.dto';
import { hrEmploymentHistory, hrProfile, hrStint } from './entities/hr';
import { MastersService } from './masters.service';
import { PeopleSettingsService } from './people-settings.service';

const listConfig: ListQueryConfig = {
  fields: {
    employeeCode: hrProfile.employeeCode,
    type: hrProfile.type,
    joiningDate: hrProfile.joiningDate,
    createdAt: hrProfile.createdAt,
  },
  searchFields: ['employeeCode', 'designation'],
  defaultSort: { field: 'employeeCode', direction: 'asc' },
};

const SERIES = 'people.employee';
const TRACKED = [
  'type',
  'workTime',
  'designation',
  'designationId',
  'gradeId',
  'branchId',
  'jobRoleId',
  'businessUnitId',
  'costCentreId',
] as const;
const asRule = <T>(fn: () => T): T => {
  try {
    return fn();
  } catch (e) {
    if (e instanceof HrRuleError) throw new BadRequestException(e.message);
    throw e;
  }
};

@Injectable()
export class ProfilesService {
  constructor(
    private readonly clock: TenantClock,
    private readonly tenantDb: TenantDbService,
    private readonly numbering: NumberingService,
    private readonly settings: PeopleSettingsService,
    private readonly employees: EmployeesService,
    private readonly branches: BranchesService,
    private readonly masters: MastersService,
    private readonly entities: LegalEntitiesService,
    private readonly suspensions: SuspensionsService,
  ) {}

  /** Without `seeSuspensions`, statuses read as if nobody were suspended. */
  async findAll(
    tenant: TenantContext,
    q: ProfileQueryDto,
    seeSuspensions = false,
    onlyBranches: readonly string[] | null = null,
  ) {
    if (q.status === 'suspended' && !seeSuspensions)
      throw new ForbiddenException('You may not see suspensions');
    const extra: SQL[] = [];
    if (onlyBranches)
      extra.push(inArray(hrProfile.branchId, [...onlyBranches]));
    if (q.type) extra.push(eq(hrProfile.type, q.type));
    const today = await this.clock.today(tenant);
    if (q.status) extra.push(...statusWhere(q.status, today, seeSuspensions));
    if (q.workTime) extra.push(eq(hrProfile.workTime, q.workTime));
    if (q.branch)
      extra.push(
        q.branch === 'none'
          ? isNull(hrProfile.branchId)
          : eq(hrProfile.branchId, q.branch),
      );
    if (q.company) extra.push(await this.companyWhere(tenant, q.company));
    if (q.joinedFrom) extra.push(gte(hrProfile.joiningDate, q.joinedFrom));
    if (q.joinedTo) extra.push(lte(hrProfile.joiningDate, q.joinedTo));
    if (q.probationDueBy)
      extra.push(
        lte(hrProfile.probationEndDate, q.probationDueBy),
        isNull(hrProfile.confirmationDate),
        isNull(hrProfile.leavingDate),
      );
    const page = await this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, hrProfile, q, listConfig, extra),
    );
    const suspended = seeSuspensions
      ? await this.suspensions.of(
          tenant,
          page.rows.map((r) => r.employeeId),
        )
      : [];
    const rows = await Promise.all(
      page.rows.map(async (r) => ({
        ...r,
        status: employmentStatus(
          r,
          suspended.filter((s) => s.employeeId === r.employeeId),
          today,
        ),
        name: (await this.employees.findOne(tenant, r.employeeId)).name,
      })),
    );
    return { ...page, rows };
  }

  /** The company follows from the branch; no branch, or a branch of no company, is the main one. */
  private async companyWhere(tenant: TenantContext, company: string) {
    const byBranch = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.entities.byBranch(db),
    );
    const of = [...byBranch].filter(
      ([, e]) => company === 'main' || e === company,
    );
    const ids = of.map(([branchId]) => branchId);
    if (company !== 'main') return inArray(hrProfile.branchId, ids);
    return or(isNull(hrProfile.branchId), notInArray(hrProfile.branchId, ids))!;
  }

  async findOne(
    tenant: TenantContext,
    employeeId: string,
    seeSuspensions = false,
  ) {
    const row = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [r] = await db
        .select()
        .from(hrProfile)
        .where(eq(hrProfile.employeeId, employeeId));
      return r;
    });
    assertFound(row, 'Profile');
    return {
      ...row,
      status: employmentStatus(
        row,
        seeSuspensions ? await this.suspensions.of(tenant, [employeeId]) : [],
        await this.clock.today(tenant),
      ),
      name: (await this.employees.findOne(tenant, employeeId)).name,
    };
  }

  /** Gives an existing employee its HR profile: a gapless code, a joining date and the first history entry. */
  async create(tenant: TenantContext, dto: CreateProfileDto) {
    const today = await this.clock.today(tenant);
    await this.employees.findOne(tenant, dto.employeeId);
    asRule(() => validateDates(dto.joiningDate, null, today));
    await this.masters.assertCostCentre(tenant, dto.costCentreId);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        if (dto.branchId) await this.branches.assertUsable(tx, [dto.branchId]);
        const [dup] = await tx
          .select({ id: hrProfile.id })
          .from(hrProfile)
          .where(eq(hrProfile.employeeId, dto.employeeId));
        if (dup)
          throw new ConflictException('This employee already has a profile');
        const master = await this.masters.resolve(tx, dto);
        const { codePrefix, codePadding, probationMonths } =
          await this.settings.read(tx);
        const probationEndDate =
          dto.probationEndDate ??
          (probationMonths > 0 && (dto.type ?? 'permanent') === 'permanent'
            ? addMonths(dto.joiningDate, probationMonths)
            : null);
        if (probationEndDate && probationEndDate < dto.joiningDate)
          throw new BadRequestException('Probation cannot end before joining');
        const { formatted } = await this.numbering.next(tx, SERIES, '', {
          prefix: codePrefix,
          padding: codePadding,
        });
        const [row] = await tx
          .insert(hrProfile)
          .values({
            ...dto,
            ...master,
            probationEndDate,
            employeeCode: formatted,
          })
          .returning();
        await tx.insert(hrStint).values({
          employeeId: dto.employeeId,
          joinedOn: dto.joiningDate,
          createdBy: tenant.userId,
        });
        await tx.insert(hrEmploymentHistory).values({
          employeeId: dto.employeeId,
          event: 'join',
          eventDate: dto.joiningDate,
          createdBy: tenant.userId,
        });
        return row;
      }),
    );
  }

  /** A leaving date makes the employee inactive and records it; clearing it reactivates them. */
  async update(
    tenant: TenantContext,
    employeeId: string,
    dto: UpdateProfileDto,
  ) {
    const today = await this.clock.today(tenant);
    await this.masters.assertCostCentre(tenant, dto.costCentreId);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [cur] = await tx
          .select()
          .from(hrProfile)
          .where(eq(hrProfile.employeeId, employeeId))
          .for('update');
        assertFound(cur, 'Profile');
        if (dto.branchId) await this.branches.assertUsable(tx, [dto.branchId]);
        const leaving =
          dto.leavingDate === undefined ? cur.leavingDate : dto.leavingDate;
        asRule(() => validateDates(cur.joiningDate, leaving, today));
        const { leavingDate: _l, leaveReason: _r, ...rest } = dto;
        void _l;
        void _r;
        const master = await this.masters.resolve(tx, dto);
        const [row] = await tx
          .update(hrProfile)
          .set({
            ...rest,
            ...master,
            leavingDate: leaving,
            isActive: isActiveFor(leaving),
            updatedAt: new Date(),
          })
          .where(and(eq(hrProfile.id, cur.id)))
          .returning();
        // The profile mirrors the latest stint: a leaving date closes it, and clearing it reopens it.
        const [latest] = await tx
          .select()
          .from(hrStint)
          .where(eq(hrStint.employeeId, employeeId))
          .orderBy(desc(hrStint.joinedOn))
          .limit(1)
          .for('update');
        if (latest)
          await tx
            .update(hrStint)
            .set({
              leftOn: leaving,
              leaveReason: leaving
                ? (dto.leaveReason ?? latest.leaveReason)
                : null,
            })
            .where(eq(hrStint.id, latest.id));
        const changes: Record<string, { from: unknown; to: unknown }> = {};
        for (const key of TRACKED)
          if (cur[key] !== row[key])
            changes[key] = { from: cur[key], to: row[key] };
        if (Object.keys(changes).length)
          await tx.insert(hrEmploymentHistory).values({
            employeeId,
            event: 'change',
            eventDate: today,
            changes,
            createdBy: tenant.userId,
          });
        if (leaving && leaving !== cur.leavingDate)
          await tx.insert(hrEmploymentHistory).values({
            employeeId,
            event: 'leave',
            eventDate: leaving,
            createdBy: tenant.userId,
          });
        return row;
      }),
    );
  }

  /** Ends probation. A confirmation is recorded once; correcting it needs a new record, not an overwrite. */
  async confirm(tenant: TenantContext, employeeId: string, date: string) {
    const current = await this.findOne(tenant, employeeId);
    if (current.leavingDate)
      throw new ConflictException('This employee has left');
    if (date < current.joiningDate || date > (await this.clock.today(tenant)))
      throw new BadRequestException(
        'The confirmation date must be between joining and today',
      );
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(hrProfile)
        .set({ confirmationDate: date, updatedAt: new Date() })
        .where(
          and(
            eq(hrProfile.employeeId, employeeId),
            isNull(hrProfile.confirmationDate),
          ),
        )
        .returning(),
    );
    if (!row) throw new ConflictException('Already confirmed');
    return row;
  }

  /** Every stint of employment, oldest first. */
  async stints(tenant: TenantContext, employeeId: string) {
    await this.findOne(tenant, employeeId);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrStint)
        .where(eq(hrStint.employeeId, employeeId))
        .orderBy(asc(hrStint.joinedOn)),
    );
  }

  /**
   * Brings a former employee back: a new stint under the same profile and employee code. The last stint must be
   * closed and the new joining date must come after it. The profile then shows the new stint.
   */
  async rejoin(tenant: TenantContext, employeeId: string, dto: RejoinDto) {
    const today = await this.clock.today(tenant);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [cur] = await tx
          .select()
          .from(hrProfile)
          .where(eq(hrProfile.employeeId, employeeId))
          .for('update');
        assertFound(cur, 'Profile');
        const stints = await tx
          .select()
          .from(hrStint)
          .where(eq(hrStint.employeeId, employeeId));
        asRule(() =>
          validateRejoin(
            stints.map((x) => ({ joinedOn: x.joinedOn, leftOn: x.leftOn })),
            dto.joiningDate,
            today,
          ),
        );
        await tx.insert(hrStint).values({
          employeeId,
          joinedOn: dto.joiningDate,
          createdBy: tenant.userId,
        });
        const [row] = await tx
          .update(hrProfile)
          .set({
            joiningDate: dto.joiningDate,
            leavingDate: null,
            // A new stint is on probation again until confirmed.
            confirmationDate: null,
            probationEndDate: null,
            isActive: true,
            updatedAt: new Date(),
          })
          .where(eq(hrProfile.id, cur.id))
          .returning();
        await tx.insert(hrEmploymentHistory).values({
          employeeId,
          event: 'rehire',
          eventDate: dto.joiningDate,
          remarks: dto.remarks,
          createdBy: tenant.userId,
        });
        return row;
      }),
    );
  }
}
