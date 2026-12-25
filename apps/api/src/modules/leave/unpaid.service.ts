import { Injectable } from '@nestjs/common';
import { and, eq, gte, lte } from 'drizzle-orm';
import { groupBy } from '../../core/common/group-by';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { unpaidUnits } from './domain/unpaid';
import { RosterService } from '../people';
import { leaveHoliday, leaveRequest, leaveType } from './entities/leave';
import { DayOffRegistry } from './day-off.registry';
import { LeaveSetupService } from './setup.service';

/** What Payroll asks Leave: how much approved unpaid leave fell in a month. */
@Injectable()
export class UnpaidLeaveService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly setup: LeaveSetupService,
    private readonly roster: RosterService,
    private readonly daysOff: DayOffRegistry,
  ) {}

  /** Leave units by employee for `YYYY-MM`, within their employment. */
  async forMonth(tenant: TenantContext, month: string) {
    const [y, m] = month.split('-').map(Number);
    const period = {
      first: `${month}-01`,
      last: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10),
    };
    const employment = await this.roster.employment(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const rows = await db
        .select({ request: leaveRequest, type: leaveType })
        .from(leaveRequest)
        .innerJoin(leaveType, eq(leaveType.id, leaveRequest.leaveTypeId))
        .where(
          and(
            eq(leaveRequest.status, 'approved'),
            eq(leaveType.isPaid, false),
            lte(leaveRequest.fromDate, period.last),
            gte(leaveRequest.toDate, period.first),
          ),
        );
      const { weeklyOff } = await this.setup.readSettings(db);
      const holidays = await db
        .select()
        .from(leaveHoliday)
        .where(eq(leaveHoliday.isOptional, false));
      const calendar = {
        weeklyOff,
        holidays: new Set(holidays.map((h) => h.holidayDate)),
      };
      const units = new Map<string, number>();
      for (const [employeeId, own] of groupBy(
        rows,
        (r) => r.request.employeeId,
      )) {
        const requests = own.map(({ request, type }) => ({
          fromDate: request.fromDate,
          toDate: request.toDate,
          units: request.units,
          countNonWorking: type.countNonWorking,
        }));
        const stints = employment.get(employeeId) ?? [];
        const personal = await this.daysOff.calendarFor(
          db,
          tenant,
          calendar,
          employeeId,
          period.first,
          period.last,
        );
        units.set(employeeId, unpaidUnits(requests, stints, period, personal));
      }
      return units;
    });
  }
}
