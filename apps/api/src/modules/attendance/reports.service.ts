import { countedPunches } from './domain/device-log';
import { AttendanceSettingsService } from './settings.service';
import { UsersService } from '../../core/users/users.service';
import { Injectable } from '@nestjs/common';
import { and, between, desc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import { TenantsService } from '../../core/tenants/tenants.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { RangeListDto } from './dto/attendance.dto';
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
    private readonly settings: AttendanceSettingsService,
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
    private readonly leave: LeaveCalendarService,
    private readonly clock: TenantClock,
    private readonly tenants: TenantsService,
    private readonly users: UsersService,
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
        .select({
          employeeId: hrPunch.employeeId,
          punchedAt: hrPunch.punchedAt,
          source: hrPunch.source,
        })
        .from(hrPunch)
        .where(
          and(
            gte(hrPunch.punchedAt, since),
            lt(hrPunch.punchedAt, new Date(since.getTime() + DAY_MS)),
          ),
        ),
    );
    const { duplicatePunchSeconds } = await this.settings.get(tenant);
    const byPerson = new Map<string, typeof punches>();
    for (const p of punches)
      byPerson.set(p.employeeId, [...(byPerson.get(p.employeeId) ?? []), p]);
    const count = new Map(
      [...byPerson].map(([id, own]) => [
        id,
        countedPunches(own, duplicatePunchSeconds).length,
      ]),
    );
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

  /** Totals per person over a range of computed days, a page of people at a time. */
  async summary(tenant: TenantContext, q: RangeListDto) {
    const of = (status: string) =>
      sql<number>`count(*) filter (where ${hrAttendanceDay.status} = ${status})::int`;
    const people = await this.employees.matching(tenant, {
      ids: q.employeeId ? [q.employeeId] : undefined,
      search: q.search,
      departmentId: q.departmentId,
    });
    const { limit = 50, offset = 0 } = q;
    const shown = people.slice(offset, offset + limit);
    const totals = shown.length
      ? await this.tenantDb.withTenantDb(tenant, (db) =>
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
            .where(
              and(
                between(hrAttendanceDay.workDate, q.from, q.to),
                inArray(
                  hrAttendanceDay.employeeId,
                  shown.map((p) => p.id),
                ),
              ),
            )
            .groupBy(hrAttendanceDay.employeeId),
        )
      : [];
    const byId = new Map(totals.map((r) => [r.employeeId, r]));
    return {
      rows: shown.map((p) => ({
        employeeId: p.id,
        employeeName: p.name,
        departmentId: p.departmentId,
        present: 0,
        halfDay: 0,
        absent: 0,
        leave: 0,
        missingPunch: 0,
        lateDays: 0,
        workedMinutes: 0,
        overtimeMinutes: 0,
        ...byId.get(p.id),
      })),
      total: people.length,
      limit,
      offset,
    };
  }

  /** The trail: every punch with where it came from and who entered it, and every lock and reopening. */
  async audit(tenant: TenantContext, q: RangeListDto) {
    const { limit = 50, offset = 0 } = q;
    const searched = q.search
      ? await this.employees.matching(tenant, { search: q.search })
      : null;
    const where = and(
      searched
        ? inArray(
            hrPunch.employeeId,
            searched.map((p) => p.id),
          )
        : undefined,
      gte(hrPunch.punchedAt, new Date(Date.parse(q.from))),
      lt(hrPunch.punchedAt, new Date(Date.parse(q.to) + DAY_MS)),
      q.employeeId ? eq(hrPunch.employeeId, q.employeeId) : undefined,
    );
    const trail = await this.tenantDb.withTenantDb(tenant, async (db) => ({
      rows: await db
        .select()
        .from(hrPunch)
        .where(where)
        .orderBy(desc(hrPunch.punchedAt))
        .limit(limit)
        .offset(offset),
      total: await db.$count(hrPunch, where),
      periods: await db
        .select()
        .from(hrAttendancePeriodLog)
        .orderBy(desc(hrAttendancePeriodLog.createdAt))
        .limit(limit),
    }));
    // A person's own lock names them by id inside the reason.
    const inReason = (reason: string | null) =>
      reason?.match(/^[0-9a-f-]{36}(?=[ :])/)?.[0];
    const names = await this.employees.namesOf(tenant, [
      ...trail.rows.map((r) => r.employeeId),
      ...trail.periods.flatMap((p) => inReason(p.reason) ?? []),
    ]);
    const emails = await this.users.emailsOf(
      [
        ...trail.rows.map((r) => r.createdBy),
        ...trail.periods.map((p) => p.actorId),
      ].flatMap((id) => id ?? []),
    );
    return {
      ...trail,
      limit,
      offset,
      rows: trail.rows.map((r) => ({
        ...r,
        employeeName: names.get(r.employeeId) ?? '',
        enteredBy: (r.createdBy && emails.get(r.createdBy)) ?? null,
      })),
      periods: trail.periods.map((p) => {
        const id = inReason(p.reason);
        return {
          ...p,
          reason: id ? p.reason!.replace(id, names.get(id) ?? id) : p.reason,
          by: emails.get(p.actorId) ?? null,
        };
      }),
    };
  }
}
