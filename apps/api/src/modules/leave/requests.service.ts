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
import { LEAVE_UNITS_PER_DAY } from '@boilerplate/contracts';
import { ApprovalsService, permits } from '../../core/approvals';
import { EmployeesService } from '../employees';
import { UserLinksService } from '../people';
import { TenantClock } from '../../core/tenants/tenant-clock';
import {
  countLeaveUnits,
  type Calendar,
  hourUnits,
  isWorkingDay,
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
import { hrHolidayClaim } from './entities/holiday-claim';
import { LEAVE_SUBJECT, lockEmployeeLeave, postEntry } from './ledger';
import { PeriodLockRegistry } from './period-lock.registry';
import { DayOffRegistry } from './day-off.registry';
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
const canAdminister = (tenant: TenantContext) => permits(tenant, APPROVE);

@Injectable()
export class LeaveRequestsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
    private readonly setup: LeaveSetupService,
    private readonly daysOff: DayOffRegistry,
    private readonly periods: PeriodLockRegistry,
    private readonly links: UserLinksService,
    private readonly clock: TenantClock,
    private readonly approvals: ApprovalsService,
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
    const today = await this.clock.today(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const leaveYear =
        year ??
        leaveYearOf(today, (await this.setup.readSettings(db)).yearStartMonth);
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
    // Read before the transaction: a second connection inside it could deadlock the pool.
    const person = await this.employees.findOne(tenant, employeeId);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await lockEmployeeLeave(tx, employeeId);
        await this.periods.assertOpen(
          tx,
          tenant,
          dto.fromDate,
          dto.toDate,
          employeeId,
        );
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
        const units = await this.count(tx, dto, settings, type, (base) =>
          this.daysOff.calendarFor(
            tx,
            tenant,
            base,
            employeeId,
            dto.fromDate,
            dto.toDate,
          ),
        );
        await this.assertNoOverlap(tx, employeeId, dto);
        if (!type.allowNegative) {
          const { available } = await this.balanceOf(
            tx,
            employeeId,
            type.id,
            year,
          );
          if (units > available)
            throw new ConflictException('Not enough leave balance');
        }
        const [row] = await tx
          .insert(leaveRequest)
          .values({
            employeeId,
            leaveTypeId: type.id,
            fromDate: dto.fromDate,
            toDate: dto.toDate,
            units,
            leaveYear: year,
            reason: dto.reason,
          })
          .returning();
        const [subjectUserId] = await this.links.userIdsFor(tx, [employeeId]);
        await this.approvals.submit(tx, tenant, {
          subject: LEAVE_SUBJECT,
          subjectId: row.id,
          title: `${person.name}: ${type.name}, ${row.fromDate} to ${row.toDate}`,
          subjectEmployeeId: employeeId,
          subjectUserId,
          context: {
            leaveTypeId: type.id,
            days: units / LEAVE_UNITS_PER_DAY,
            departmentId: person.departmentId,
          },
          overridePermission: APPROVE,
        });
        return row;
      }),
    );
  }

  /** Decides the current approval step; the leave itself changes when the outcome event is applied. */
  async decide(
    tenant: TenantContext,
    id: string,
    decision: 'approve' | 'reject',
    note?: string,
  ) {
    const request = await this.find(tenant, id);
    await this.tenantDb.withTenantDb(tenant, (db) =>
      this.periods.assertOpen(
        db,
        tenant,
        request.fromDate,
        request.toDate,
        request.employeeId,
      ),
    );
    const open = await this.approvals.openFor(tenant, LEAVE_SUBJECT, id);
    if (!open) throw new ConflictException('Already decided');
    return this.approvals.decide(tenant, open.id, decision, note);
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
        await this.periods.assertOpen(
          tx,
          tenant,
          current.fromDate,
          current.toDate,
          current.employeeId,
        );
        const [row] = await tx
          .update(leaveRequest)
          .set({ status: 'cancelled' })
          .where(eq(leaveRequest.id, id))
          .returning();
        await this.approvals.withdraw(tx, tenant, LEAVE_SUBJECT, id);
        if (current.status === 'approved')
          await postEntry(tx, row, 'reversal', row.units, tenant.userId);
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

  private async count(
    tx: NodePgDatabase,
    dto: ApplyLeaveDto,
    { weeklyOff, dayMinutes }: { weeklyOff: number[]; dayMinutes: number },
    type: typeof leaveType.$inferSelect,
    personal: (base: Calendar) => Promise<Calendar>,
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
    const calendar = await personal({
      weeklyOff,
      holidays: new Set(rows.map((r) => r.holidayDate)),
    });
    try {
      if (dto.hours !== undefined) {
        if (!type.allowHours)
          throw new LeaveRuleError('That leave type is not taken in hours');
        if (dto.fromDate !== dto.toDate || dto.halfDay)
          throw new LeaveRuleError('Hourly leave is for one date');
        if (!isWorkingDay(dto.fromDate, calendar))
          throw new LeaveRuleError('That is not a working day');
        return hourUnits(dto.hours, dayMinutes);
      }
      return countLeaveUnits(
        dto.fromDate,
        dto.toDate,
        dto.halfDay ?? false,
        calendar,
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
    const [waiting] = await tx
      .select({ date: hrHolidayClaim.holidayDate })
      .from(hrHolidayClaim)
      .where(
        and(
          eq(hrHolidayClaim.employeeId, employeeId),
          eq(hrHolidayClaim.status, 'pending'),
          gte(hrHolidayClaim.holidayDate, dto.fromDate),
          lte(hrHolidayClaim.holidayDate, dto.toDate),
        ),
      )
      .limit(1);
    if (waiting)
      throw new ConflictException(
        `Your holiday claim for ${waiting.date} is still waiting`,
      );
  }

  private async balanceOf(
    db: NodePgDatabase,
    employeeId: string,
    leaveTypeId: string,
    leaveYear: number,
  ) {
    const [entries] = await db
      .select({
        total: sql<number>`coalesce(sum(${leaveEntry.units}), 0)::int`,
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
        total: sql<number>`coalesce(sum(${leaveRequest.units}), 0)::int`,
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
}
