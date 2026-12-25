import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, asc, between, eq, inArray, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { LeaveCalendarService } from '../leave';
import { RosterService as PeopleRoster } from '../people';
import { overlapsNext, rotate } from './domain/roster';
import { resolveAssignment, type Placement } from './domain/shift';
import type {
  GenerateRosterDto,
  RotationDto,
  SetRosterDto,
} from './dto/roster.dto';
import { hrRosterDay, hrShiftRotation } from './entities/roster';
import { hrShift, hrShiftAssignment } from './entities/shift';
import { AttendanceLocksService } from './locks.service';

type Plan = { employeeId: string; workDate: string; shiftId: string | null };

const DAY_MS = 86_400_000;
// Two months, the same limit as reading attendance.
const MAX_DAYS = 62;

export function span(from: string, to: string): string[] {
  const out: string[] = [];
  for (let at = Date.parse(from); at <= Date.parse(to); at += DAY_MS) {
    out.push(new Date(at).toISOString().slice(0, 10));
    if (out.length > MAX_DAYS) break;
  }
  if (!out.length || out.length > MAX_DAYS)
    throw new BadRequestException('Ask for at most two months at a time');
  return out;
}

/** Who is planned to work what, date by date. */
@Injectable()
export class ShiftRosterService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
    private readonly people: PeopleRoster,
    private readonly leave: LeaveCalendarService,
    private readonly locks: AttendanceLocksService,
  ) {}

  rotations(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(hrShiftRotation).orderBy(asc(hrShiftRotation.name)),
    );
  }

  addRotation(tenant: TenantContext, dto: RotationDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.assertShifts(db, dto.pattern);
      const [row] = await db.insert(hrShiftRotation).values(dto).returning();
      return row;
    });
  }

  async set(tenant: TenantContext, dto: SetRosterDto) {
    const dates = span(dto.from, dto.to);
    return this.save(
      tenant,
      dto.employeeIds.flatMap((employeeId) =>
        dates.map((workDate) => ({
          employeeId,
          workDate,
          shiftId: dto.shiftId ?? null,
        })),
      ),
    );
  }

  async generate(tenant: TenantContext, dto: GenerateRosterDto) {
    const dates = span(dto.from, dto.to);
    const [rotation] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrShiftRotation)
        .where(eq(hrShiftRotation.id, dto.rotationId)),
    );
    assertFound(rotation, 'Rotation');
    return this.save(
      tenant,
      dto.employeeIds.flatMap((employeeId, person) =>
        rotate(rotation.pattern, dates, person * (dto.stagger ?? 0)).map(
          (d) => ({ employeeId, workDate: d.date, shiftId: d.shiftId }),
        ),
      ),
    );
  }

  /** The shift each person has on each date: the roster, or else their assignment. */
  async resolve(
    tenant: Pick<TenantContext, 'schemaName'>,
    employeeIds: string[],
    dates: string[],
  ): Promise<(Plan & { rostered: boolean })[]> {
    if (!employeeIds.length || !dates.length) return [];
    const context = tenant as TenantContext;
    const placements: Placement[] = [];
    for (const employeeId of employeeIds) {
      const person = await this.employees.findOne(context, employeeId);
      placements.push({
        employeeId,
        departmentId: person.departmentId,
        branchId: await this.people.branchOf(tenant, employeeId),
      });
    }
    const { assignments, rostered } = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => ({
        assignments: await db.select().from(hrShiftAssignment),
        rostered: await db
          .select()
          .from(hrRosterDay)
          .where(
            and(
              inArray(hrRosterDay.employeeId, employeeIds),
              between(hrRosterDay.workDate, dates[0], dates[dates.length - 1]),
            ),
          ),
      }),
    );
    const planned = new Map(
      rostered.map((r) => [`${r.employeeId}:${r.workDate}`, r.shiftId]),
    );
    return placements.flatMap((p) =>
      dates.map((workDate) => {
        const key = `${p.employeeId}:${workDate}`;
        return {
          employeeId: p.employeeId,
          workDate,
          rostered: planned.has(key),
          shiftId: planned.has(key)
            ? planned.get(key)!
            : (resolveAssignment(assignments, p, workDate)?.shiftId ?? null),
        };
      }),
    );
  }

  /** The plan as shown to people: company weekly offs and holidays are off unless a shift was rostered. */
  async plan(tenant: TenantContext, employeeIds: string[], dates: string[]) {
    const rows = await this.resolve(tenant, employeeIds, dates);
    const sorted = [...dates].sort();
    const claimed = await this.leave.claimedHolidays(
      tenant,
      sorted[0],
      sorted[sorted.length - 1],
    );
    return this.withOffDays(rows, await this.leave.calendar(tenant)).map(
      (r) => ({
        ...r,
        off: r.off || !!claimed.get(r.employeeId)?.has(r.workDate),
      }),
    );
  }

  private withOffDays(
    rows: (Plan & { rostered: boolean })[],
    calendar: { weeklyOff: number[]; holidays: ReadonlySet<string> },
  ) {
    return rows.map((r) => ({
      ...r,
      off:
        !r.rostered &&
        (calendar.holidays.has(r.workDate) ||
          calendar.weeklyOff.includes(new Date(r.workDate).getUTCDay())),
    }));
  }

  /** Days where fewer people are due, and not on leave, than a shift needs. */
  async shortages(tenant: TenantContext, from: string, to: string) {
    const dates = span(from, to);
    const plan = await this.resolve(
      tenant,
      await this.employees.allIds(tenant),
      dates,
    );
    const away = await this.leave.approvedDays(tenant, from, to);
    const calendar = await this.leave.calendar(tenant);
    const claimed = await this.leave.claimedHolidays(tenant, from, to);
    const shifts = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(hrShift),
    );
    const count = new Map<string, number>();
    for (const p of this.withOffDays(plan, calendar)) {
      if (
        !p.shiftId ||
        p.off ||
        away.get(p.employeeId)?.has(p.workDate) ||
        claimed.get(p.employeeId)?.has(p.workDate)
      )
        continue;
      const key = `${p.workDate}:${p.shiftId}`;
      count.set(key, (count.get(key) ?? 0) + 1);
    }
    return dates
      .filter((d) => !calendar.holidays.has(d))
      .flatMap((date) =>
        shifts
          .filter((s) => s.isActive && s.minStaff > 0)
          .map((s) => ({
            date,
            shiftId: s.id,
            shift: s.name,
            needed: s.minStaff,
            planned: count.get(`${date}:${s.id}`) ?? 0,
          }))
          .filter((r) => r.planned < r.needed),
      );
  }

  private async save(tenant: TenantContext, rows: Plan[]) {
    const dates = rows.map((r) => r.workDate);
    await this.locks.assertOpen(
      tenant,
      rows.map((r) => r.employeeId),
      ...dates,
    );
    for (const id of new Set(rows.map((r) => r.employeeId)))
      await this.employees.findOne(tenant, id);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const shifts = await this.assertShifts(
          tx,
          rows.map((r) => r.shiftId),
        );
        for (let i = 1; i < rows.length; i++) {
          const [a, b] = [rows[i - 1], rows[i]];
          if (a.employeeId !== b.employeeId || !a.shiftId || !b.shiftId)
            continue;
          if (
            overlapsNext(
              shifts.get(a.shiftId)!.segments,
              shifts.get(b.shiftId)!.segments,
            )
          )
            throw new ConflictException(
              `The shift on ${a.workDate} runs into the next one`,
            );
        }
        await tx
          .insert(hrRosterDay)
          .values(rows)
          .onConflictDoUpdate({
            target: [hrRosterDay.employeeId, hrRosterDay.workDate],
            set: { shiftId: sql`excluded.shift_id` },
          });
        return { days: rows.length };
      }),
    );
  }

  private async assertShifts(db: NodePgDatabase, ids: (string | null)[]) {
    const wanted = [...new Set(ids.filter((id): id is string => !!id))];
    const found = wanted.length
      ? await db.select().from(hrShift).where(inArray(hrShift.id, wanted))
      : [];
    if (found.length !== wanted.length || found.some((s) => !s.isActive))
      throw new BadRequestException('That shift cannot be used');
    return new Map(found.map((s) => [s.id, s]));
  }
}
