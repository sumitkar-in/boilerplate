import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, between, desc, eq, inArray, lte, gte } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { groupBy } from '../../core/common/group-by';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { UnpaidLeaveService } from '../leave';
import { AttendanceDaysService } from './days.service';
import { summarise } from './domain/summary';
import { hrAttendanceDay } from './entities/attendance';
import {
  hrAttendancePeriod,
  hrAttendancePeriodLog,
  hrAttendanceSummary,
} from './entities/period';
import { hrAttendanceRequest } from './entities/request';

export function monthDates(month: string) {
  const [year, number] = month.split('-').map(Number);
  const days = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return { first: `${month}-01`, last: `${month}-${days}`, days };
}

@Injectable()
export class AttendancePeriodsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
    private readonly days: AttendanceDaysService,
    private readonly unpaidLeave: UnpaidLeaveService,
    private readonly clock: TenantClock,
  ) {}

  list(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrAttendancePeriod)
        .orderBy(desc(hrAttendancePeriod.month)),
    );
  }

  /** Recalculates the month one last time, refuses anything unsettled, then freezes it. */
  async lock(
    tenant: TenantContext,
    month: string,
    acceptMissingPunches = false,
  ) {
    const { first, last, days } = monthDates(month);
    if ((await this.clock.today(tenant)) <= last)
      throw new BadRequestException('Lock a month after it has ended');
    if (await this.summaries(tenant, month))
      throw new ConflictException(`${month} is already locked`);
    const ids = await this.employees.allIds(tenant);
    await this.days.recalculate(tenant, ids, first, last);
    const unpaid = await this.unpaidLeave.forMonth(tenant, month);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [waiting] = await tx
          .select({ id: hrAttendanceRequest.id })
          .from(hrAttendanceRequest)
          .where(
            and(
              eq(hrAttendanceRequest.status, 'pending'),
              lte(hrAttendanceRequest.fromDate, last),
              gte(hrAttendanceRequest.toDate, first),
            ),
          )
          .limit(1);
        if (waiting)
          throw new ConflictException(
            'Decide the waiting attendance requests first',
          );
        const rows = await tx
          .select()
          .from(hrAttendanceDay)
          .where(between(hrAttendanceDay.workDate, first, last));
        const missing = rows.filter((r) => r.status === 'missing_punch');
        if (missing.length && !acceptMissingPunches)
          throw new ConflictException(
            `${missing.length} days have a missing punch`,
          );
        const [period] = await tx
          .insert(hrAttendancePeriod)
          .values({ month, lockedBy: tenant.userId })
          .returning();
        const summaries = [...groupBy(rows, (r) => r.employeeId)].map(
          ([employeeId, own]) => ({
            month,
            employeeId,
            ...summarise(own, unpaid.get(employeeId) ?? 0, days),
          }),
        );
        if (summaries.length)
          await tx.insert(hrAttendanceSummary).values(summaries);
        await tx
          .insert(hrAttendancePeriodLog)
          .values({ month, action: 'lock', actorId: tenant.userId });
        return period;
      }),
    );
  }

  /** For a mistake found before pay is settled. The reason stays on record. */
  reopen(tenant: TenantContext, month: string, reason: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [row] = await tx
          .delete(hrAttendancePeriod)
          .where(eq(hrAttendancePeriod.month, month))
          .returning();
        assertFound(row, 'Locked month');
        await tx.insert(hrAttendancePeriodLog).values({
          month,
          action: 'reopen',
          reason,
          actorId: tenant.userId,
        });
        return { ok: true };
      }),
    );
  }

  /** The frozen month by employee, or null while it is still open. Payroll reads this and nothing else. */
  summaries(tenant: Pick<TenantContext, 'schemaName'>, month: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [period] = await db
        .select()
        .from(hrAttendancePeriod)
        .where(inArray(hrAttendancePeriod.month, [month]));
      if (!period) return null;
      const rows = await db
        .select()
        .from(hrAttendanceSummary)
        .where(eq(hrAttendanceSummary.month, month));
      return new Map(rows.map((r) => [r.employeeId, r]));
    });
  }
}
