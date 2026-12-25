import { Injectable } from '@nestjs/common';
import { and, eq, gte, lte } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { countLeaveUnits, LeaveRuleError } from './domain/leave-days';
import { leaveHoliday, leaveRequest, leaveType } from './entities/leave';
import { LeaveSetupService } from './setup.service';

/** What Payroll asks Leave: how much approved unpaid leave fell in a month. */
@Injectable()
export class UnpaidLeaveService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly setup: LeaveSetupService,
  ) {}

  /** Leave units by employee for `YYYY-MM`. A request crossing the month end counts only its days inside it. */
  forMonth(tenant: TenantContext, month: string) {
    const from = `${month}-01`;
    const [y, m] = month.split('-').map(Number);
    const to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const rows = await db
        .select({ request: leaveRequest, type: leaveType })
        .from(leaveRequest)
        .innerJoin(leaveType, eq(leaveType.id, leaveRequest.leaveTypeId))
        .where(
          and(
            eq(leaveRequest.status, 'approved'),
            eq(leaveType.isPaid, false),
            lte(leaveRequest.fromDate, to),
            gte(leaveRequest.toDate, from),
          ),
        );
      const { weeklyOff } = await this.setup.readSettings(db);
      const holidays = new Set(
        (
          await db
            .select()
            .from(leaveHoliday)
            .where(eq(leaveHoliday.isOptional, false))
        ).map((h) => h.holidayDate),
      );
      const units = new Map<string, number>();
      for (const { request, type } of rows) {
        const inside = request.fromDate >= from && request.toDate <= to;
        let used = request.units;
        if (!inside) {
          try {
            used = countLeaveUnits(
              request.fromDate > from ? request.fromDate : from,
              request.toDate < to ? request.toDate : to,
              false,
              { weeklyOff, holidays },
              type.countNonWorking,
            );
          } catch (e) {
            // Only days off fell inside this month.
            if (!(e instanceof LeaveRuleError)) throw e;
            used = 0;
          }
        }
        units.set(
          request.employeeId,
          (units.get(request.employeeId) ?? 0) + used,
        );
      }
      return units;
    });
  }
}
