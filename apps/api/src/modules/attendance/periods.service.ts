import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import {
  and,
  between,
  desc,
  eq,
  inArray,
  lte,
  gte,
  notInArray,
  sql,
} from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { groupBy } from '../../core/common/group-by';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { LeaveCalendarService, UnpaidLeaveService } from '../leave';
import { RosterService } from '../people';
import { AttendanceDaysService } from './days.service';
import { employedOnly } from './domain/employed';
import { summarise } from './domain/summary';
import { hrShift } from './entities/shift';
import { hrAttendanceDay } from './entities/attendance';
import {
  hrAttendancePeriod,
  hrAttendancePersonLock,
  hrAttendancePeriodLog,
  hrAttendanceSummary,
} from './entities/period';
import { hrAttendanceRequest } from './entities/request';

/** Why a locked month (or one person's) may no longer be opened, or null. Runs inside the reopening transaction. */
export type ReopenGuard = (
  db: NodePgDatabase,
  tenant: TenantContext,
  month: string,
  employeeId: string | null,
) => Promise<string | null>;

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
    private readonly leaveCalendar: LeaveCalendarService,
    private readonly roster: RosterService,
  ) {}

  private readonly reopenGuards: ReopenGuard[] = [];

  /** Whoever settles money on a locked month refuses its reopening here, without Attendance knowing about them. */
  blockReopen(guard: ReopenGuard) {
    this.reopenGuards.push(guard);
  }

  private async assertMayReopen(
    tx: NodePgDatabase,
    tenant: TenantContext,
    month: string,
    employeeId: string | null = null,
  ) {
    for (const guard of this.reopenGuards) {
      const refusal = await guard(tx, tenant, month, employeeId);
      if (refusal) throw new ConflictException(refusal);
    }
  }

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
    acceptUnpaidOvertime = false,
    /** Set to freeze one person's days up to the day they leave, ahead of the month. */
    person?: { employeeId: string; upTo: string },
  ) {
    const { first, last: monthEnd, days } = monthDates(month);
    const last = person?.upTo ?? monthEnd;
    if ((await this.clock.today(tenant)) <= last)
      throw new BadRequestException(
        person
          ? 'Lock after their last day'
          : 'Lock a month after it has ended',
      );
    if (await this.summaries(tenant, month))
      throw new ConflictException(`${month} is already locked`);
    const employment = await this.roster.employment(tenant);
    const leftOn = (id: string) => employment.get(id)?.at(-1)?.leftOn;
    if (person) {
      if (leftOn(person.employeeId) !== person.upTo)
        throw new ConflictException('That is not their leaving date');
      if (person.upTo.slice(0, 7) !== month)
        throw new BadRequestException('Their leaving date is in another month');
    } else {
      // A lock left behind by an exit that was cancelled or moved would cut their month short.
      await this.tenantDb.withTenantDb(tenant, (db) =>
        db.transaction(async (tx) => {
          const locks = await tx
            .select()
            .from(hrAttendancePersonLock)
            .where(eq(hrAttendancePersonLock.month, month));
          for (const l of locks)
            if (leftOn(l.employeeId) !== l.upTo)
              await this.thaw(tx, month, l.employeeId);
        }),
      );
    }
    const ids = person
      ? [person.employeeId]
      : await this.employees.allIds(tenant);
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
              person
                ? eq(hrAttendanceRequest.employeeId, person.employeeId)
                : undefined,
              lte(hrAttendanceRequest.fromDate, last),
              gte(hrAttendanceRequest.toDate, first),
            ),
          )
          .limit(1);
        if (waiting)
          throw new ConflictException(
            'Decide the waiting attendance requests first',
          );
        if (
          await this.leaveCalendar.hasPending(
            tx,
            first,
            last,
            person?.employeeId,
          )
        )
          throw new ConflictException(
            'Decide the waiting leave requests first',
          );
        // Someone frozen on their own keeps what was taken then; the month neither checks nor redoes them.
        const already = new Set(
          person
            ? []
            : (
                await tx
                  .select()
                  .from(hrAttendancePersonLock)
                  .where(eq(hrAttendancePersonLock.month, month))
              ).map((l) => l.employeeId),
        );
        const rows = (
          await tx
            .select()
            .from(hrAttendanceDay)
            .where(
              and(
                between(hrAttendanceDay.workDate, first, last),
                person
                  ? eq(hrAttendanceDay.employeeId, person.employeeId)
                  : undefined,
              ),
            )
        ).filter((r) => !already.has(r.employeeId));
        if (rows.some((r) => r.status === 'pending'))
          throw new ConflictException('A shift of the month is still running');
        const missing = rows.filter((r) => r.status === 'missing_punch');
        if (missing.length && !acceptMissingPunches)
          throw new ConflictException(
            `${missing.length} days have a missing punch`,
          );
        const asked = await tx
          .select()
          .from(hrAttendanceRequest)
          .where(
            and(
              eq(hrAttendanceRequest.kind, 'overtime'),
              between(hrAttendanceRequest.fromDate, first, last),
            ),
          );
        const decided = new Set(
          asked.map((r) => `${r.employeeId}:${r.fromDate}`),
        );
        const unasked = rows.filter(
          (r) =>
            r.overtimeMinutes > 0 &&
            !decided.has(`${r.employeeId}:${r.workDate}`),
        );
        if (unasked.length && !acceptUnpaidOvertime)
          throw new ConflictException(
            `${unasked.length} days have overtime nobody asked to be paid`,
          );
        const fullDay = new Map(
          (await tx.select().from(hrShift)).map((s) => [
            s.id,
            s.fullDayMinutes,
          ]),
        );
        const approved = groupBy(
          asked.filter((r) => r.status === 'approved'),
          (r) => r.employeeId,
        );
        const [period] = person
          ? await this.freezePerson(tx, tenant, month, person)
          : await tx
              .insert(hrAttendancePeriod)
              .values({ month, lockedBy: tenant.userId })
              .returning();
        const employed = employedOnly(rows, employment);
        const summaries = [...groupBy(employed, (r) => r.employeeId)].map(
          ([employeeId, own]) => ({
            month,
            employeeId,
            ...summarise(
              own.map((d) => ({
                ...d,
                fullDayMinutes: fullDay.get(d.shiftId ?? '') ?? 0,
              })),
              days,
              new Map(
                (approved.get(employeeId) ?? []).map((r) => [
                  r.fromDate,
                  r.minutes ?? 0,
                ]),
              ),
            ),
            // With nothing tracked there is no working day to judge by, so Leave's own month rule applies.
            ...(own.every((d) => d.status === 'not_tracked') && {
              unpaidUnits: unpaid.get(employeeId) ?? 0,
            }),
          }),
        );
        if (summaries.length)
          await tx.insert(hrAttendanceSummary).values(summaries);
        await tx.insert(hrAttendancePeriodLog).values({
          month,
          action: 'lock',
          reason: person && `${person.employeeId} to ${person.upTo}`,
          actorId: tenant.userId,
        });
        return period;
      }),
    );
  }

  /**
   * What some people have earned over a few finished days of an open month, for paying on account. Days with a
   * missing punch and overtime are left for the month's close. A person with a shift still running or a day not
   * tracked has no summary, only the reason.
   */
  async between(
    tenant: TenantContext,
    employeeIds: string[],
    from: string,
    to: string,
  ) {
    await this.days.recalculate(tenant, employeeIds, from, to);
    const employment = await this.roster.employment(tenant);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const rows = await db
        .select()
        .from(hrAttendanceDay)
        .where(
          and(
            between(hrAttendanceDay.workDate, from, to),
            inArray(hrAttendanceDay.employeeId, employeeIds),
          ),
        );
      const fullDay = new Map(
        (await db.select().from(hrShift)).map((s) => [s.id, s.fullDayMinutes]),
      );
      const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
      return new Map(
        [...groupBy(employedOnly(rows, employment), (r) => r.employeeId)].map(
          ([employeeId, own]) => {
            const reason = own.some((d) => d.status === 'pending')
              ? ('SHIFT_RUNNING' as const)
              : own.some((d) => d.status === 'not_tracked')
                ? ('NOT_TRACKED' as const)
                : null;
            const settled = own.filter((d) => d.status !== 'missing_punch');
            return [
              employeeId,
              reason
                ? { reason }
                : {
                    summary: summarise(
                      settled.map((d) => ({
                        ...d,
                        overtimeMinutes: 0,
                        workedMinutes: d.workedMinutes - d.overtimeMinutes,
                        fullDayMinutes: fullDay.get(d.shiftId ?? '') ?? 0,
                      })),
                      days,
                    ),
                  },
            ] as const;
          },
        ),
      );
    });
  }

  private async thaw(tx: NodePgDatabase, month: string, employeeId: string) {
    await tx
      .delete(hrAttendanceSummary)
      .where(
        and(
          eq(hrAttendanceSummary.month, month),
          eq(hrAttendanceSummary.employeeId, employeeId),
        ),
      );
    return tx
      .delete(hrAttendancePersonLock)
      .where(
        and(
          eq(hrAttendancePersonLock.employeeId, employeeId),
          eq(hrAttendancePersonLock.month, month),
        ),
      )
      .returning();
  }

  /** Undoes one person's freeze, to correct a mistake before they are settled. */
  reopenPerson(
    tenant: TenantContext,
    month: string,
    employeeId: string,
    reason: string,
  ) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [period] = await tx
          .select()
          .from(hrAttendancePeriod)
          .where(eq(hrAttendancePeriod.month, month));
        if (period) throw new ConflictException(`Reopen ${month} first`);
        await this.assertMayReopen(tx, tenant, month, employeeId);
        const [row] = await this.thaw(tx, month, employeeId);
        assertFound(row, 'Lock');
        await tx.insert(hrAttendancePeriodLog).values({
          month,
          action: 'reopen',
          reason: `${employeeId}: ${reason}`.slice(0, 500),
          actorId: tenant.userId,
        });
        return { ok: true };
      }),
    );
  }

  /** Locking again, for a leaving date that moved, replaces what was frozen before. */
  private async freezePerson(
    tx: NodePgDatabase,
    tenant: TenantContext,
    month: string,
    person: { employeeId: string; upTo: string },
  ) {
    await tx
      .delete(hrAttendanceSummary)
      .where(
        and(
          eq(hrAttendanceSummary.month, month),
          eq(hrAttendanceSummary.employeeId, person.employeeId),
        ),
      );
    const values = {
      upTo: person.upTo,
      lockedBy: tenant.userId,
      lockedAt: sql`clock_timestamp()`,
    };
    return tx
      .insert(hrAttendancePersonLock)
      .values({ employeeId: person.employeeId, month, ...values })
      .onConflictDoUpdate({
        target: [
          hrAttendancePersonLock.employeeId,
          hrAttendancePersonLock.month,
        ],
        set: values,
      })
      .returning();
  }

  /** One person's frozen month and when it was taken, from their own lock or the month's. */
  async summaryOf(
    tenant: Pick<TenantContext, 'schemaName'>,
    month: string,
    employeeId: string,
  ) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [own] = await db
        .select()
        .from(hrAttendancePersonLock)
        .where(
          and(
            eq(hrAttendancePersonLock.employeeId, employeeId),
            eq(hrAttendancePersonLock.month, month),
          ),
        );
      const [period] = await db
        .select()
        .from(hrAttendancePeriod)
        .where(eq(hrAttendancePeriod.month, month));
      const lock = own ?? period;
      if (!lock) return null;
      const [row] = await db
        .select()
        .from(hrAttendanceSummary)
        .where(
          and(
            eq(hrAttendanceSummary.month, month),
            eq(hrAttendanceSummary.employeeId, employeeId),
          ),
        );
      return { row, lockedAt: lock.lockedAt, upTo: own?.upTo ?? null };
    });
  }

  /** For a mistake found before pay is settled. The reason stays on record. */
  reopen(tenant: TenantContext, month: string, reason: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await this.assertMayReopen(tx, tenant, month);
        const [row] = await tx
          .delete(hrAttendancePeriod)
          .where(eq(hrAttendancePeriod.month, month))
          .returning();
        assertFound(row, 'Locked month');
        const kept = tx
          .select({ id: hrAttendancePersonLock.employeeId })
          .from(hrAttendancePersonLock)
          .where(eq(hrAttendancePersonLock.month, month));
        await tx
          .delete(hrAttendanceSummary)
          .where(
            and(
              eq(hrAttendanceSummary.month, month),
              notInArray(hrAttendanceSummary.employeeId, kept),
            ),
          );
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

  /** When the month was locked, or null while it is open. */
  async lockedAt(tenant: Pick<TenantContext, 'schemaName'>, month: string) {
    const [period] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ lockedAt: hrAttendancePeriod.lockedAt })
        .from(hrAttendancePeriod)
        .where(eq(hrAttendancePeriod.month, month)),
    );
    return period?.lockedAt ?? null;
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
