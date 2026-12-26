import { Injectable } from '@nestjs/common';
import {
  and,
  asc,
  between,
  eq,
  gte,
  inArray,
  lt,
  lte,
  sql,
  desc,
} from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { dateInZone } from '../../core/tenants/date-in-zone';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { TenantsService } from '../../core/tenants/tenants.service';
import { LeaveCalendarService } from '../leave';
import { RosterService } from '../people';
import { withoutRepeats } from './domain/device-log';
import { computeDay, workDateOf, type ShiftWindow } from './domain/day';
import { zonedInstant } from './domain/zoned';
import { hrAttendanceDay, hrPunch } from './entities/attendance';
import { hrAttendanceRequest } from './entities/request';
import { hrShift } from './entities/shift';
import { AttendanceLocksService } from './locks.service';
import { ShiftRosterService } from './roster.service';
import { AttendanceSettingsService } from './settings.service';

export type TenantRef = Pick<TenantContext, 'tenantId' | 'schemaName'>;

const DAY_MS = 86_400_000;
const shiftDate = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);

export function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = shiftDate(d, 1)) out.push(d);
  return out;
}

/** Stands in for the shift on a rostered day off, so work done then is still counted. */
const dayOffWindow = (date: string): ShiftWindow => ({
  date,
  start: 0,
  end: 0,
  breakMinutes: 0,
  graceInMinutes: 0,
  graceOutMinutes: 0,
  fullDayMinutes: 0,
  halfDayMinutes: 0,
  overtimeAfterMinutes: 0,
  isFlexible: true,
});

/** Rebuilds attendance days from punches, shifts, holidays and approved leave. */
@Injectable()
export class AttendanceDaysService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly roster: RosterService,
    private readonly leave: LeaveCalendarService,
    private readonly tenants: TenantsService,
    private readonly settings: AttendanceSettingsService,
    private readonly locks: AttendanceLocksService,
    private readonly shiftPlan: ShiftRosterService,
  ) {}

  /** The instants those dates start and end at in the company's time zone. */
  async instants(tenant: TenantRef, from: string, to: string) {
    const zone = (await this.tenants.getSettings(tenant.tenantId))?.settings
      .general.timezone;
    return [
      new Date(zonedInstant(from, 0, zone)),
      new Date(zonedInstant(shiftDate(to, 1), 0, zone)),
    ] as const;
  }

  async recalculate(
    tenant: TenantRef,
    employeeIds: string[],
    from: string,
    to: string,
    now = new Date(),
  ) {
    if (!employeeIds.length || to < from) return { days: 0 };
    const zone = (await this.tenants.getSettings(tenant.tenantId))?.settings
      .general.timezone;
    const claimed = await this.leave.claimedHolidays(tenant, from, to);
    const [calendar, leave, employment, settings] = await Promise.all([
      this.leave.calendar(tenant),
      this.leave.approvedDays(
        tenant,
        from,
        to,
        new Set(['attendance', 'leave']),
      ),
      this.roster.employment(tenant),
      this.settings.get(tenant),
    ]);
    const duties = await this.duties(tenant, from, to);
    const today = dateInZone(now, zone);
    const locked = await this.locks.lockedMonths(tenant, [
      ...new Set(datesBetween(from, to).map((d) => d.slice(0, 7))),
    ]);
    let days = 0;
    for (const employeeId of employeeIds) {
      const frozen = await this.locks.personLocks(tenant, employeeId);
      const around = datesBetween(shiftDate(from, -1), shiftDate(to, 1));
      const planned = await this.shiftPlan.resolve(
        tenant,
        [employeeId],
        around,
      );
      const rows = await this.tenantDb.withTenantDb(tenant, async (db) => {
        // A day either side, so night shifts and early punches are placed correctly.
        const windows = await this.windows(db, planned, zone);
        const shifts = [...windows.values()].map((w) => w.window);
        const punches = await db
          .select()
          .from(hrPunch)
          .where(
            and(
              eq(hrPunch.employeeId, employeeId),
              gte(
                hrPunch.punchedAt,
                new Date(zonedInstant(shiftDate(from, -1), 0, zone)),
              ),
              lt(
                hrPunch.punchedAt,
                new Date(zonedInstant(shiftDate(to, 3), 0, zone)),
              ),
            ),
          )
          .orderBy(asc(hrPunch.punchedAt));
        const byDate = new Map<string, number[]>();
        const fromDevice = punches.map((p) => ({
          at: p.punchedAt.getTime(),
          fromDevice: p.source === 'device',
        }));
        for (const at of withoutRepeats(
          fromDevice,
          settings.duplicatePunchSeconds,
        )) {
          const date =
            workDateOf(
              at,
              shifts,
              settings.windowBeforeMinutes,
              settings.windowAfterMinutes,
            ) ?? dateInZone(new Date(at), zone);
          byDate.set(date, [...(byDate.get(date) ?? []), at]);
        }
        const stints = employment.get(employeeId);
        const wanted = datesBetween(from, to).filter(
          (d) => d <= today && !locked.has(d.slice(0, 7)),
        );
        const open = wanted.filter((d) => {
          const upTo = frozen.get(d.slice(0, 7));
          return !upTo || d > upTo;
        });
        return open.map((date) => {
          const found = windows.get(date);
          const plan = planned.find((p) => p.workDate === date);
          const employed =
            !stints ||
            stints.some(
              (s) => s.joinedOn <= date && (!s.leftOn || date <= s.leftOn),
            );
          const over = found
            ? now.getTime() >
              found.window.end + settings.windowAfterMinutes * 60_000
            : date < today;
          const duty = duties.get(`${employeeId}:${date}`) ?? null;
          const result = computeDay({
            onDuty: !!duty,
            shift:
              found?.window ?? (plan?.rostered ? dayOffWindow(date) : null),
            punches: byDate.get(date) ?? [],
            // A rostered shift makes a weekly off a working day; a rostered day off makes any day one.
            offDay:
              calendar.holidays.has(date) || claimed.get(employeeId)?.has(date)
                ? 'holiday'
                : plan?.rostered
                  ? plan.shiftId
                    ? null
                    : 'weekly_off'
                  : calendar.weeklyOff.includes(new Date(date).getUTCDay())
                    ? 'weekly_off'
                    : null,
            leaveUnits: leave.get(employeeId)?.get(date)?.units ?? 0,
            tracked:
              employed &&
              !!settings.trackingFrom &&
              date >= settings.trackingFrom,
            over,
          });
          return {
            ...result,
            employeeId,
            workDate: date,
            shiftId: found?.shiftId ?? null,
            duty,
            unpaidLeaveUnits:
              leave.get(employeeId)?.get(date)?.unpaidUnits ?? 0,
            firstIn: result.firstIn === null ? null : new Date(result.firstIn),
            lastOut: result.lastOut === null ? null : new Date(result.lastOut),
            computedAt: now,
          };
        });
      });
      days += await this.save(tenant, rows);
    }
    return { days };
  }

  /** The work date a punch counts towards: a night shift's early hours belong to the day before. */
  async workDateFor(tenant: TenantRef, employeeId: string, at: Date) {
    const zone = (await this.tenants.getSettings(tenant.tenantId))?.settings
      .general.timezone;
    const date = dateInZone(at, zone);
    const settings = await this.settings.get(tenant);
    const planned = await this.shiftPlan.resolve(
      tenant,
      [employeeId],
      [shiftDate(date, -1), date, shiftDate(date, 1)],
    );
    const windows = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.windows(db, planned, zone),
    );
    return (
      workDateOf(
        at.getTime(),
        [...windows.values()].map((w) => w.window),
        settings.windowBeforeMinutes,
        settings.windowAfterMinutes,
      ) ?? date
    );
  }

  /** Approved away-from-office days, keyed `employee:date`. */
  private async duties(tenant: TenantRef, from: string, to: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrAttendanceRequest)
        .where(
          and(
            eq(hrAttendanceRequest.status, 'approved'),
            inArray(hrAttendanceRequest.kind, [
              'on_duty',
              'work_from_home',
              'outdoor',
            ]),
            lte(hrAttendanceRequest.fromDate, to),
            gte(hrAttendanceRequest.toDate, from),
          ),
        ),
    );
    return new Map(
      rows.flatMap((r) =>
        datesBetween(r.fromDate, r.toDate).map(
          (date) => [`${r.employeeId}:${date}`, r.kind as string] as const,
        ),
      ),
    );
  }

  list(tenant: TenantRef, employeeIds: string[], from: string, to: string) {
    if (!employeeIds.length) return Promise.resolve([]);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrAttendanceDay)
        .where(
          and(
            inArray(hrAttendanceDay.employeeId, employeeIds),
            between(hrAttendanceDay.workDate, from, to),
          ),
        )
        .orderBy(
          asc(hrAttendanceDay.workDate),
          asc(hrAttendanceDay.employeeId),
        ),
    );
  }

  /** One page of computed days, newest first. */
  page(
    tenant: TenantRef,
    employeeIds: string[],
    from: string,
    to: string,
    limit: number,
    offset: number,
  ) {
    if (!employeeIds.length) return Promise.resolve({ rows: [], total: 0 });
    const where = and(
      inArray(hrAttendanceDay.employeeId, employeeIds),
      between(hrAttendanceDay.workDate, from, to),
    );
    return this.tenantDb.withTenantDb(tenant, async (db) => ({
      rows: await db
        .select()
        .from(hrAttendanceDay)
        .where(where)
        .orderBy(
          desc(hrAttendanceDay.workDate),
          asc(hrAttendanceDay.employeeId),
        )
        .limit(limit)
        .offset(offset),
      total: await db.$count(hrAttendanceDay, where),
    }));
  }

  /** The dates an instant could belong to: its own and the one before. */
  async recalculateAround(tenant: TenantRef, employeeId: string, at: Date) {
    await this.recalculateSpan(tenant, employeeId, at, at);
  }

  /** Every work date that punches between two instants can belong to. */
  async recalculateSpan(
    tenant: TenantRef,
    employeeId: string,
    first: Date,
    last: Date,
  ) {
    const zone = (await this.tenants.getSettings(tenant.tenantId))?.settings
      .general.timezone;

    await this.recalculate(
      tenant,
      [employeeId],
      shiftDate(dateInZone(first, zone), -1),
      shiftDate(dateInZone(last, zone), 1),
    );
  }

  private async windows(
    db: Parameters<Parameters<TenantDbService['withTenantDb']>[1]>[0],
    planned: { workDate: string; shiftId: string | null }[],
    zone: string | undefined,
  ) {
    const shifts = new Map(
      (await db.select().from(hrShift)).map((s) => [s.id, s]),
    );
    const found = new Map<string, { shiftId: string; window: ShiftWindow }>();
    for (const { workDate: date, shiftId } of planned) {
      const shift = shiftId ? shifts.get(shiftId) : undefined;
      if (!shift) continue;
      const { segments } = shift;
      found.set(date, {
        shiftId: shift.id,
        window: {
          ...shift,
          date,
          start: zonedInstant(date, segments[0].start, zone),
          end: zonedInstant(date, segments[segments.length - 1].end, zone),
        },
      });
    }
    return found;
  }

  private async save(
    tenant: TenantRef,
    rows: (typeof hrAttendanceDay.$inferInsert)[],
  ) {
    if (!rows.length) return 0;
    const excluded = (column: string) => sql.raw(`excluded.${column}`);
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(hrAttendanceDay)
        .values(rows)
        .onConflictDoUpdate({
          target: [hrAttendanceDay.employeeId, hrAttendanceDay.workDate],
          set: {
            shiftId: excluded('shift_id'),
            status: excluded('status'),
            firstIn: excluded('first_in'),
            lastOut: excluded('last_out'),
            workedMinutes: excluded('worked_minutes'),
            breakMinutes: excluded('break_minutes'),
            lateMinutes: excluded('late_minutes'),
            earlyMinutes: excluded('early_minutes'),
            overtimeMinutes: excluded('overtime_minutes'),
            leaveUnits: excluded('leave_units'),
            absentUnits: excluded('absent_units'),
            computedAt: excluded('computed_at'),
            duty: excluded('duty'),
            unpaidLeaveUnits: excluded('unpaid_leave_units'),
          },
        }),
    );
    return rows.length;
  }
}
