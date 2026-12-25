import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { and, eq, gte, inArray, lte, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { UserLinksService } from '../people';
import { TenantClock } from '../../core/tenants/tenant-clock';
import {
  countHalfDays,
  leaveYearOf,
  LeaveRuleError,
} from './domain/leave-days';
import type {
  AllocateDto,
  ApplyLeaveDto,
  LeaveRequestQueryDto,
} from './dto/leave.dto';
import {
  leaveEntry,
  leaveHoliday,
  leaveRequest,
  leaveType,
} from './entities/leave';
import { LeaveSetupService } from './setup.service';

const listConfig: ListQueryConfig = {
  fields: {
    fromDate: leaveRequest.fromDate,
    createdAt: leaveRequest.createdAt,
  },
  searchFields: [],
  defaultSort: { field: 'fromDate', direction: 'desc' },
};

const APPROVE = 'leave:requests:approve';
const canAdminister = (tenant: TenantContext) =>
  ['*', 'leave:*', APPROVE].some((p) => tenant.permissions.has(p));

@Injectable()
export class LeaveRequestsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
    private readonly setup: LeaveSetupService,
    private readonly links: UserLinksService,
    private readonly clock: TenantClock,
  ) {}

  /** The employee the caller's login is linked to; self-service never goes by email. */
  self(tenant: TenantContext) {
    return this.links.self(tenant);
  }

  async list(
    tenant: TenantContext,
    query: LeaveRequestQueryDto,
    employeeIds?: string[],
  ) {
    const extra: SQL[] = [];
    if (query.status) extra.push(eq(leaveRequest.status, query.status));
    if (employeeIds)
      extra.push(
        employeeIds.length
          ? inArray(leaveRequest.employeeId, employeeIds)
          : sql`false`,
      );
    const page = await this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, leaveRequest, query, listConfig, extra),
    );
    const names = await this.employees.namesOf(tenant, [
      ...new Set(page.rows.map((r) => r.employeeId)),
    ]);
    return {
      ...page,
      rows: page.rows.map((r) => ({
        ...r,
        employeeName: names.get(r.employeeId) ?? '',
      })),
    };
  }

  /** What everyone below the caller in the reporting line has asked for. */
  async team(tenant: TenantContext, query: LeaveRequestQueryDto) {
    const me = await this.self(tenant);
    const reports = await this.employees.reportIds(tenant, me.id);
    return this.list(tenant, query, reports);
  }

  /** Balance per type for one leave year (the current one by default), with what is still awaiting approval. */
  async balances(tenant: TenantContext, employeeId: string, year?: number) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const leaveYear =
        year ??
        leaveYearOf(
          await this.clock.today(tenant),
          (await this.setup.readSettings(db)).yearStartMonth,
        );
      const types = await db.select().from(leaveType).orderBy(leaveType.name);
      return Promise.all(
        types.map(async (type) => ({
          leaveTypeId: type.id,
          name: type.name,
          leaveYear,
          ...(await this.balanceOf(db, employeeId, type.id, leaveYear)),
        })),
      );
    });
  }

  async allocate(tenant: TenantContext, dto: AllocateDto) {
    await this.employees.findOne(tenant, dto.employeeId);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(leaveEntry)
        .values({ ...dto, kind: 'allocation', createdBy: tenant.userId })
        .returning(),
    );
    return row;
  }

  async apply(tenant: TenantContext, employeeId: string, dto: ApplyLeaveDto) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await this.lock(tx, employeeId);
        const [type] = await tx
          .select()
          .from(leaveType)
          .where(eq(leaveType.id, dto.leaveTypeId));
        if (!type?.isActive)
          throw new BadRequestException('That leave type cannot be used');
        const settings = await this.setup.readSettings(tx);
        const year = leaveYearOf(dto.fromDate, settings.yearStartMonth);
        if (leaveYearOf(dto.toDate, settings.yearStartMonth) !== year)
          throw new BadRequestException('Apply separately for each leave year');
        const halfDays = await this.count(tx, dto, settings.weeklyOff, type);
        await this.assertNoOverlap(tx, employeeId, dto);
        if (!type.allowNegative) {
          const { available } = await this.balanceOf(
            tx,
            employeeId,
            type.id,
            year,
          );
          if (halfDays > available)
            throw new ConflictException('Not enough leave balance');
        }
        const [row] = await tx
          .insert(leaveRequest)
          .values({
            employeeId,
            leaveTypeId: type.id,
            fromDate: dto.fromDate,
            toDate: dto.toDate,
            halfDays,
            leaveYear: year,
            reason: dto.reason,
          })
          .returning();
        return row;
      }),
    );
  }

  /** Approves or rejects a pending request. Nobody decides their own. */
  async decide(
    tenant: TenantContext,
    id: string,
    decision: 'approved' | 'rejected',
    note?: string,
  ) {
    const request = await this.find(tenant, id);
    await this.assertMayDecide(tenant, request.employeeId);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [row] = await tx
          .update(leaveRequest)
          .set({
            status: decision,
            decidedBy: tenant.userId,
            decidedAt: new Date(),
            decisionNote: note,
          })
          .where(
            and(eq(leaveRequest.id, id), eq(leaveRequest.status, 'pending')),
          )
          .returning();
        if (!row) throw new ConflictException('Already decided');
        if (decision === 'approved')
          await this.post(tx, row, 'taken', -row.halfDays, tenant.userId);
        return row;
      }),
    );
  }

  /** The employee withdraws their own request; an administrator may cancel any. Approved leave is credited back. */
  async cancel(tenant: TenantContext, id: string) {
    const request = await this.find(tenant, id);
    if (!canAdminister(tenant)) {
      const me = await this.self(tenant);
      if (me.id !== request.employeeId)
        throw new ForbiddenException('This is not your request');
      const today = await this.clock.today(tenant);
      if (request.status === 'approved' && request.fromDate <= today)
        throw new ConflictException(
          'Leave that has started is cancelled by an administrator',
        );
    }
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [current] = await tx
          .select()
          .from(leaveRequest)
          .where(eq(leaveRequest.id, id))
          .for('update');
        if (!['pending', 'approved'].includes(current.status))
          throw new ConflictException('This request is already closed');
        const [row] = await tx
          .update(leaveRequest)
          .set({ status: 'cancelled' })
          .where(eq(leaveRequest.id, id))
          .returning();
        if (current.status === 'approved')
          await this.post(tx, row, 'reversal', row.halfDays, tenant.userId);
        return row;
      }),
    );
  }

  private async find(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(leaveRequest).where(eq(leaveRequest.id, id)),
    );
    return assertFound(row, 'Leave request');
  }

  private async assertMayDecide(tenant: TenantContext, employeeId: string) {
    const me = await this.links.employeeIdFor(tenant, tenant.userId);
    if (me === employeeId)
      throw new ForbiddenException('You cannot decide your own leave');
    if (canAdminister(tenant)) return;
    const reports = me ? await this.employees.reportIds(tenant, me) : [];
    if (!reports.includes(employeeId))
      throw new ForbiddenException(
        'Only someone above them in the reporting line can decide this',
      );
  }

  /** Serialises one employee's applications, so two cannot both spend the same balance. */
  private async lock(tx: NodePgDatabase, employeeId: string) {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(current_schema() || ':leave:' || ${employeeId}, 0))`,
    );
  }

  private async count(
    tx: NodePgDatabase,
    dto: ApplyLeaveDto,
    weeklyOff: number[],
    type: typeof leaveType.$inferSelect,
  ) {
    const rows = await tx
      .select()
      .from(leaveHoliday)
      .where(
        and(
          eq(leaveHoliday.isOptional, false),
          gte(leaveHoliday.holidayDate, dto.fromDate),
          lte(leaveHoliday.holidayDate, dto.toDate),
        ),
      );
    try {
      return countHalfDays(
        dto.fromDate,
        dto.toDate,
        dto.halfDay ?? false,
        { weeklyOff, holidays: new Set(rows.map((r) => r.holidayDate)) },
        type.countNonWorking,
      );
    } catch (e) {
      if (e instanceof LeaveRuleError) throw new BadRequestException(e.message);
      throw e;
    }
  }

  private async assertNoOverlap(
    tx: NodePgDatabase,
    employeeId: string,
    dto: ApplyLeaveDto,
  ) {
    const [clash] = await tx
      .select({ id: leaveRequest.id })
      .from(leaveRequest)
      .where(
        and(
          eq(leaveRequest.employeeId, employeeId),
          inArray(leaveRequest.status, ['pending', 'approved']),
          lte(leaveRequest.fromDate, dto.toDate),
          gte(leaveRequest.toDate, dto.fromDate),
        ),
      )
      .limit(1);
    if (clash)
      throw new ConflictException('Leave is already requested for those dates');
  }

  private async balanceOf(
    db: NodePgDatabase,
    employeeId: string,
    leaveTypeId: string,
    leaveYear: number,
  ) {
    const [entries] = await db
      .select({
        total: sql<number>`coalesce(sum(${leaveEntry.halfDays}), 0)::int`,
      })
      .from(leaveEntry)
      .where(
        and(
          eq(leaveEntry.employeeId, employeeId),
          eq(leaveEntry.leaveTypeId, leaveTypeId),
          eq(leaveEntry.leaveYear, leaveYear),
        ),
      );
    const [waiting] = await db
      .select({
        total: sql<number>`coalesce(sum(${leaveRequest.halfDays}), 0)::int`,
      })
      .from(leaveRequest)
      .where(
        and(
          eq(leaveRequest.employeeId, employeeId),
          eq(leaveRequest.leaveTypeId, leaveTypeId),
          eq(leaveRequest.leaveYear, leaveYear),
          eq(leaveRequest.status, 'pending'),
        ),
      );
    return {
      balance: entries.total,
      pending: waiting.total,
      available: entries.total - waiting.total,
    };
  }

  private async post(
    tx: NodePgDatabase,
    request: typeof leaveRequest.$inferSelect,
    kind: 'taken' | 'reversal',
    halfDays: number,
    userId: string,
  ) {
    await tx.insert(leaveEntry).values({
      employeeId: request.employeeId,
      leaveTypeId: request.leaveTypeId,
      leaveYear: request.leaveYear,
      halfDays,
      kind,
      requestId: request.id,
      createdBy: userId,
    });
  }
}
