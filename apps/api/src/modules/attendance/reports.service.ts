import { Injectable } from '@nestjs/common';
import { and, asc, between, desc, eq, gte, lt, sql } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import { TenantsService } from '../../core/tenants/tenants.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { LeaveCalendarService } from '../leave';
import { hrAttendanceDay, hrPunch } from './entities/attendance';
import { zonedInstant } from './domain/zoned';
import { hrAttendancePeriodLog } from './entities/period';

const DAY_MS = 86_400_000;

/** Read-only views over computed days and punches. */
@Injectable()
export class AttendanceReportsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
    private readonly leave: LeaveCalendarService,
    private readonly clock: TenantClock,
    private readonly tenants: TenantsService,
  ) {}

  /** Who is in today, who is on leave and who has not punched yet. Read straight from punches, so it is live. */
  async today(tenant: TenantContext) {
    const date = await this.clock.today(tenant);
    const ids = await this.employees.allIds(tenant);
    const away = await this.leave.approvedDays(tenant, date, date);
    const zone = (await this.tenants.getSettings(tenant.tenantId))?.settings
      .general.timezone;
    const since = new Date(zonedInstant(date, 0, zone));
    const punches = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ employeeId: hrPunch.employeeId })
        .from(hrPunch)
        .where(
          and(
            gte(hrPunch.punchedAt, since),
            lt(hrPunch.punchedAt, new Date(since.getTime() + DAY_MS)),
          ),
        ),
    );
    const count = new Map<string, number>();
    for (const p of punches)
      count.set(p.employeeId, (count.get(p.employeeId) ?? 0) + 1);
    const names = await this.employees.namesOf(tenant, ids);
    const state = (id: string) => {
      const n = count.get(id);
      if (n) return n % 2 ? 'in' : 'out';
      return away.get(id)?.has(date) ? 'leave' : 'not_in';
    };
    const people = ids.map((id) => ({
      employeeId: id,
      employeeName: names.get(id) ?? '',
      state: state(id),
    }));
    return { date, people };
  }

  /** Totals per person, with their department, over a range of computed days. */
  async summary(tenant: TenantContext, from: string, to: string) {
    const of = (status: string) =>
      sql<number>`count(*) filter (where ${hrAttendanceDay.status} = ${status})::int`;
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          employeeId: hrAttendanceDay.employeeId,
          present: of('present'),
          halfDay: of('half_day'),
          absent: of('absent'),
          leave: of('leave'),
          missingPunch: of('missing_punch'),
          lateDays: sql<number>`count(*) filter (where ${hrAttendanceDay.lateMinutes} > 0)::int`,
          workedMinutes: sql<number>`sum(${hrAttendanceDay.workedMinutes})::int`,
          overtimeMinutes: sql<number>`sum(${hrAttendanceDay.overtimeMinutes})::int`,
        })
        .from(hrAttendanceDay)
        .where(between(hrAttendanceDay.workDate, from, to))
        .groupBy(hrAttendanceDay.employeeId)
        .orderBy(asc(hrAttendanceDay.employeeId)),
    );
    const people = await this.employees.placementsOf(
      tenant,
      rows.map((r) => r.employeeId),
    );
    return rows.map((r) => ({
      ...r,
      employeeName: people.get(r.employeeId)?.name ?? '',
      departmentId: people.get(r.employeeId)?.departmentId ?? null,
    }));
  }

  /** The trail: every punch with where it came from and who entered it, and every lock and reopening. */
  async audit(
    tenant: TenantContext,
    employeeId: string | undefined,
    from: string,
    to: string,
  ) {
    return this.tenantDb.withTenantDb(tenant, async (db) => ({
      punches: await db
        .select()
        .from(hrPunch)
        .where(
          and(
            gte(hrPunch.punchedAt, new Date(Date.parse(from))),
            lt(hrPunch.punchedAt, new Date(Date.parse(to) + DAY_MS)),
            employeeId ? eq(hrPunch.employeeId, employeeId) : undefined,
          ),
        )
        .orderBy(desc(hrPunch.punchedAt))
        .limit(500),
      periods: await db
        .select()
        .from(hrAttendancePeriodLog)
        .orderBy(desc(hrAttendancePeriodLog.createdAt))
        .limit(50),
    }));
  }
}
