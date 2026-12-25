import { Injectable } from '@nestjs/common';
import { and, eq, gte, lte } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { LEAVE_UNITS_PER_DAY } from '@boilerplate/contracts';
import { groupBy } from '../../core/common/group-by';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { isWorkingDay, type Calendar } from './domain/leave-days';
import { leaveHoliday, leaveRequest, leaveType } from './entities/leave';
import { LeaveSetupService } from './setup.service';

export type LeaveDay = { units: number; isPaid: boolean };
const DAY_MS = 86_400_000;

/** What other modules may ask Leave: which days are off, and who is on approved leave. */
@Injectable()
export class LeaveCalendarService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly setup: LeaveSetupService,
  ) {}

  calendar(tenant: Pick<TenantContext, 'schemaName'>): Promise<Calendar> {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const { weeklyOff } = await this.setup.readSettings(db);
      const holidays = await db
        .select({ date: leaveHoliday.holidayDate })
        .from(leaveHoliday)
        .where(eq(leaveHoliday.isOptional, false));
      return { weeklyOff, holidays: new Set(holidays.map((h) => h.date)) };
    });
  }

  /** Whose leave a request is and the dates it covers, read inside the caller's transaction. */
  async rangeOf(db: NodePgDatabase, requestId: string) {
    const [row] = await db
      .select({
        employeeId: leaveRequest.employeeId,
        from: leaveRequest.fromDate,
        to: leaveRequest.toDate,
      })
      .from(leaveRequest)
      .where(eq(leaveRequest.id, requestId));
    return row ?? null;
  }

  /** Approved leave by employee and date, in units of a day. */
  async approvedDays(
    tenant: Pick<TenantContext, 'schemaName'>,
    from: string,
    to: string,
  ): Promise<Map<string, Map<string, LeaveDay>>> {
    const calendar = await this.calendar(tenant);
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ request: leaveRequest, type: leaveType })
        .from(leaveRequest)
        .innerJoin(leaveType, eq(leaveType.id, leaveRequest.leaveTypeId))
        .where(
          and(
            eq(leaveRequest.status, 'approved'),
            lte(leaveRequest.fromDate, to),
            gte(leaveRequest.toDate, from),
          ),
        ),
    );
    const result = new Map<string, Map<string, LeaveDay>>();
    for (const [employeeId, own] of groupBy(
      rows,
      (r) => r.request.employeeId,
    )) {
      const days = new Map<string, LeaveDay>();
      for (const { request, type } of own) {
        const counted: string[] = [];
        const last = Date.parse(request.toDate);
        for (let at = Date.parse(request.fromDate); at <= last; at += DAY_MS) {
          const date = new Date(at).toISOString().slice(0, 10);
          if (type.countNonWorking || isWorkingDay(date, calendar))
            counted.push(date);
        }
        const units = Math.min(
          LEAVE_UNITS_PER_DAY,
          Math.round(request.units / Math.max(counted.length, 1)),
        );
        for (const date of counted)
          if (date >= from && date <= to)
            days.set(date, {
              units: Math.min(
                LEAVE_UNITS_PER_DAY,
                units + (days.get(date)?.units ?? 0),
              ),
              isPaid: type.isPaid && (days.get(date)?.isPaid ?? true),
            });
      }
      result.set(employeeId, days);
    }
    return result;
  }
}
