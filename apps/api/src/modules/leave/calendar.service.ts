import { hrHolidayClaim } from './entities/holiday-claim';
import { Injectable } from '@nestjs/common';
import { and, eq, gte, lte } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { LEAVE_UNITS_PER_DAY } from '@boilerplate/contracts';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { DayOffRegistry } from './day-off.registry';
import { leaveDates, type Calendar } from './domain/leave-days';
import { leaveHoliday, leaveRequest, leaveType } from './entities/leave';
import { LeaveSetupService } from './setup.service';

export type LeaveDay = { units: number; unpaidUnits: number };
/** What other modules may ask Leave: which days are off, and who is on approved leave. */
@Injectable()
export class LeaveCalendarService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly setup: LeaveSetupService,
    private readonly daysOff: DayOffRegistry,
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

  /** Optional holidays approved for particular people, by employee. */
  async claimedHolidays(
    tenant: Pick<TenantContext, 'schemaName'>,
    from: string,
    to: string,
  ): Promise<Map<string, Set<string>>> {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrHolidayClaim)
        .where(
          and(
            eq(hrHolidayClaim.status, 'approved'),
            gte(hrHolidayClaim.holidayDate, from),
            lte(hrHolidayClaim.holidayDate, to),
          ),
        ),
    );
    const byPerson = new Map<string, Set<string>>();
    for (const r of rows)
      byPerson.set(
        r.employeeId,
        (byPerson.get(r.employeeId) ?? new Set()).add(r.holidayDate),
      );
    return byPerson;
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

  /**
   * Approved leave by employee and date, in units of a day, against each person's own days off. `features` says
   * which modules' plans to consult; a worker has no signed-in tenant to take them from.
   */
  async approvedDays(
    tenant: Pick<TenantContext, 'schemaName'>,
    from: string,
    to: string,
    features?: ReadonlySet<string>,
  ): Promise<Map<string, Map<string, LeaveDay>>> {
    const calendar = await this.calendar(tenant);
    const context = {
      ...tenant,
      enabledFeatures:
        features ?? (tenant as TenantContext).enabledFeatures ?? new Set(),
    } as TenantContext;
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const rows = await db
        .select({ request: leaveRequest, type: leaveType })
        .from(leaveRequest)
        .innerJoin(leaveType, eq(leaveType.id, leaveRequest.leaveTypeId))
        .where(
          and(
            eq(leaveRequest.status, 'approved'),
            lte(leaveRequest.fromDate, to),
            gte(leaveRequest.toDate, from),
          ),
        );
      const result = new Map<string, Map<string, LeaveDay>>();
      for (const { request, type } of rows) {
        const own = await this.daysOff.calendarFor(
          db,
          context,
          calendar,
          request.employeeId,
          request.fromDate,
          request.toDate,
        );
        const dates = leaveDates(
          request.fromDate,
          request.toDate,
          own,
          type.countNonWorking,
        );
        const units = Math.min(
          LEAVE_UNITS_PER_DAY,
          Math.round(request.units / Math.max(dates.length, 1)),
        );
        const days =
          result.get(request.employeeId) ?? new Map<string, LeaveDay>();
        result.set(request.employeeId, days);
        for (const date of dates) {
          if (date < from || date > to) continue;
          const day = days.get(date) ?? { units: 0, unpaidUnits: 0 };
          const room = LEAVE_UNITS_PER_DAY - day.units;
          const added = Math.min(units, room);
          days.set(date, {
            units: day.units + added,
            unpaidUnits: day.unpaidUnits + (type.isPaid ? 0 : added),
          });
        }
      }
      return result;
    });
  }

  /** Whether any request touching the range still waits for a decision. */
  async hasPending(
    db: NodePgDatabase,
    from: string,
    to: string,
    employeeId?: string,
  ) {
    const [row] = await db
      .select({ id: leaveRequest.id })
      .from(leaveRequest)
      .where(
        and(
          eq(leaveRequest.status, 'pending'),
          employeeId ? eq(leaveRequest.employeeId, employeeId) : undefined,
          lte(leaveRequest.fromDate, to),
          gte(leaveRequest.toDate, from),
        ),
      )
      .limit(1);
    if (row) return true;
    const [claim] = await db
      .select({ id: hrHolidayClaim.id })
      .from(hrHolidayClaim)
      .where(
        and(
          eq(hrHolidayClaim.status, 'pending'),
          employeeId ? eq(hrHolidayClaim.employeeId, employeeId) : undefined,
          gte(hrHolidayClaim.holidayDate, from),
          lte(hrHolidayClaim.holidayDate, to),
        ),
      )
      .limit(1);
    return !!claim;
  }
}
